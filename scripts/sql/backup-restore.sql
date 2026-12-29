-- Backup, restore, template import, pindah cabang, dan catatan keamanan.

-- 1. Status DITOLAK untuk akses yang tidak wajar.
alter table public.audit_log drop constraint if exists audit_log_status_check;
alter table public.audit_log add constraint audit_log_status_check check (status = any (array['BERHASIL', 'GAGAL', 'DITOLAK']));

create or replace function public.catat_aktivitas(
  p_auth_id uuid, p_aksi text, p_modul text, p_deskripsi text,
  p_status text default 'BERHASIL', p_data jsonb default null, p_ip text default null, p_ua text default null,
  p_unit_id uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_pengguna uuid; v_nama text; v_peran text; v_unit uuid; v_perangkat uuid; v_ip inet;
begin
  if p_auth_id is not null then
    select p.id, coalesce(pg.nama, p.username), coalesce(up.role, p.role), p.unit_id
      into v_pengguna, v_nama, v_peran, v_unit
    from public.pengguna p
    left join public.pegawai pg on pg.id = p.pegawai_id
    left join public.user_profiles up on up.user_id = p.auth_user_id
    where p.auth_user_id = p_auth_id limit 1;
    select pr.id into v_perangkat from public.perangkat pr
    where pr.pengguna_id = v_pengguna and pr.aktif order by pr.last_seen_at desc nulls last limit 1;
  end if;
  begin v_ip := nullif(btrim(split_part(coalesce(p_ip, ''), ',', 1)), '')::inet; exception when others then v_ip := null; end;

  insert into public.audit_log (pengguna_id, perangkat_id, unit_id, aksi, modul, deskripsi, data_sesudah, ip_address, user_agent,
    status, auth_user_id, nama_pengguna, peran, jumlah)
  values (v_pengguna, v_perangkat, coalesce(p_unit_id, v_unit), upper(p_aksi), p_modul, p_deskripsi, public.audit_bersih(p_data), v_ip,
    left(p_ua, 400), case when p_status in ('GAGAL', 'DITOLAK') then p_status else 'BERHASIL' end, p_auth_id,
    coalesce(v_nama, case when p_auth_id is null then 'Tidak dikenal' end), v_peran, 1);
end $$;
revoke all on function public.catat_aktivitas(uuid, text, text, text, text, jsonb, text, text, uuid) from public, anon, authenticated;
grant execute on function public.catat_aktivitas(uuid, text, text, text, text, jsonb, text, text, uuid) to service_role;

-- 2. Katalog tabel untuk backup/restore/template: kolom, tipe, kunci, relasi, pilihan isian, urutan aman.
create or replace function public.data_katalog()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare hasil jsonb;
begin
  with recursive tabel as (
    select c.oid, c.relname as nama
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  ), fk as (
    select con.conrelid, con.confrelid, a.attname as kolom, af.attname as ke_kolom, rt.relname as ke_tabel
    from pg_constraint con
    join pg_class rt on rt.oid = con.confrelid
    join lateral unnest(con.conkey, con.confkey) as k(src, dst) on true
    join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.src
    join pg_attribute af on af.attrelid = con.confrelid and af.attnum = k.dst
    where con.contype = 'f' and array_length(con.conkey, 1) = 1
  ), tingkat as (
    select t.oid, 0 as lv from tabel t
    union all
    select f.conrelid, tg.lv + 1 from fk f join tingkat tg on tg.oid = f.confrelid
    where f.conrelid <> f.confrelid and tg.lv < 30
  ), urut as (
    select oid, max(lv) as lv from tingkat group by oid
  )
  select jsonb_agg(jsonb_build_object(
      'nama', t.nama,
      'urutan', u.lv,
      'kunci', (select jsonb_agg(a.attname order by a.attnum) from pg_constraint p join pg_attribute a on a.attrelid = p.conrelid and a.attnum = any (p.conkey)
                where p.conrelid = t.oid and p.contype = 'p'),
      'kolom', (select jsonb_agg(jsonb_build_object(
                  'nama', col.column_name,
                  'tipe', col.udt_name,
                  'wajib', col.is_nullable = 'NO' and col.column_default is null and col.is_identity = 'NO' and col.is_generated = 'NEVER',
                  'otomatis', col.is_generated = 'ALWAYS' or col.identity_generation = 'ALWAYS',
                  'bawaan', col.column_default is not null or col.is_identity = 'YES',
                  'pilihan', (select to_jsonb(array_agg(distinct m[1]))
                              from pg_constraint ck, regexp_matches(pg_get_constraintdef(ck.oid), '''([^'']+)''::text', 'g') m
                              where ck.conrelid = t.oid and ck.contype = 'c'
                                and pg_get_constraintdef(ck.oid) ~ ('\(+' || col.column_name || '\)?(::text)? = ANY')),
                  'relasi', (select jsonb_build_object('tabel', f.ke_tabel, 'kolom', f.ke_kolom) from fk f where f.conrelid = t.oid and f.kolom = col.column_name limit 1)
                ) order by col.ordinal_position)
                from information_schema.columns col where col.table_schema = 'public' and col.table_name = t.nama)
    ) order by u.lv, t.nama)
  into hasil
  from tabel t join urut u on u.oid = t.oid;
  return hasil;
end $$;
revoke all on function public.data_katalog() from public, anon, authenticated;
grant execute on function public.data_katalog() to service_role;

-- 3. Riwayat backup (file disimpan di Storage bucket "backup", privat).
create table if not exists public.backup_riwayat (
  id uuid primary key default gen_random_uuid(),
  nama_file text not null,
  path text not null,
  ukuran_bytes bigint,
  jenis text not null default 'MANUAL' check (jenis in ('MANUAL', 'OTOMATIS', 'PINDAH_CABANG')),
  jumlah_tabel integer,
  jumlah_baris integer,
  dibuat_oleh text,
  created_at timestamptz not null default now()
);
alter table public.backup_riwayat enable row level security;
drop policy if exists josjis_admin_only on public.backup_riwayat;
create policy josjis_admin_only on public.backup_riwayat for select to authenticated using ((select public.is_active_admin()));

insert into storage.buckets (id, name, public) values ('backup', 'backup', false) on conflict (id) do nothing;

-- 4. Reset untuk pindah cabang: hapus data kerja, sisakan akun Admin (beserta pegawai dan unitnya) dan tabel referensi.
--    Hanya service role (dipanggil server setelah sandi dan backup diperiksa).
create or replace function public.reset_cabang(p_simpan text[] default array['document_requirement', 'master_dokumen', 'pk_biaya_rule', 'asuradur', 'dashboard_settings'])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_admin_pengguna uuid[]; v_admin_pegawai uuid[]; v_admin_unit uuid[]; v_admin_cabang uuid[]; v_admin_auth uuid[];
  r record; n int; hasil jsonb := '{}'::jsonb; v_auth_hapus uuid[];
  khusus text[] := array['audit_log', 'backup_riwayat', 'pengguna', 'pengguna_unit', 'user_profiles', 'user_sessions', 'perangkat', 'pegawai', 'unit', 'cabang'];
begin
  select array_agg(up.user_id) into v_admin_auth from public.user_profiles up where up.role = 'ADMIN' and up.status = 'AKTIF';
  if coalesce(array_length(v_admin_auth, 1), 0) = 0 then
    raise exception 'Tidak ada akun Admin aktif. Reset dibatalkan.';
  end if;
  select array_agg(p.id), array_agg(p.pegawai_id) filter (where p.pegawai_id is not null)
    into v_admin_pengguna, v_admin_pegawai from public.pengguna p where p.auth_user_id = any (v_admin_auth);
  select array_agg(distinct u) into v_admin_unit from (
    select unit_id u from public.pengguna where id = any (coalesce(v_admin_pengguna, '{}')) and unit_id is not null
    union select unit_id from public.pegawai where id = any (coalesce(v_admin_pegawai, '{}')) and unit_id is not null
    union select unit_id from public.pengguna_unit where pengguna_id = any (coalesce(v_admin_pengguna, '{}'))) x;
  select array_agg(distinct c) into v_admin_cabang from (
    select cabang_id c from public.unit where id = any (coalesce(v_admin_unit, '{}')) and cabang_id is not null
    union select cabang_id from public.pegawai where id = any (coalesce(v_admin_pegawai, '{}')) and cabang_id is not null) x;
  select array_agg(user_id) into v_auth_hapus from public.user_profiles where not (user_id = any (v_admin_auth));

  -- data kerja: dari tabel paling "anak" ke paling "induk"
  for r in
    select (e ->> 'nama') as nama from jsonb_array_elements(public.data_katalog()) e
    order by (e ->> 'urutan')::int desc, e ->> 'nama'
  loop
    continue when r.nama = any (p_simpan) or r.nama = any (khusus);
    execute format('delete from public.%I', r.nama);
    get diagnostics n = row_count;
    if n > 0 then hasil := hasil || jsonb_build_object(r.nama, n); end if;
  end loop;

  delete from public.user_sessions where not (user_id = any (v_admin_auth));
  delete from public.perangkat where not (pengguna_id = any (coalesce(v_admin_pengguna, '{}')));
  delete from public.pengguna_unit where not (pengguna_id = any (coalesce(v_admin_pengguna, '{}')));
  delete from public.pengguna where not (id = any (coalesce(v_admin_pengguna, '{}')));
  get diagnostics n = row_count; hasil := hasil || jsonb_build_object('pengguna', n);
  delete from public.user_profiles where not (user_id = any (v_admin_auth));
  delete from public.pegawai where not (id = any (coalesce(v_admin_pegawai, '{}')));
  get diagnostics n = row_count; hasil := hasil || jsonb_build_object('pegawai', n);
  delete from public.unit where not (id = any (coalesce(v_admin_unit, '{}')));
  get diagnostics n = row_count; hasil := hasil || jsonb_build_object('unit', n);
  delete from public.cabang where not (id = any (coalesce(v_admin_cabang, '{}')));

  return jsonb_build_object('dihapus', hasil, 'akun_auth_dihapus', to_jsonb(coalesce(v_auth_hapus, '{}')));
end $$;
revoke all on function public.reset_cabang(text[]) from public, anon, authenticated;
grant execute on function public.reset_cabang(text[]) to service_role;
