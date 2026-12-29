-- Audit Log lengkap: semua perubahan data (Admin, MKS, Pengawas) tercatat otomatis.
-- Tampil 1 bulan terakhir, tersimpan 3 bulan, lalu dihapus permanen tiap hari.

alter table public.audit_log
  add column if not exists auth_user_id uuid,
  add column if not exists nama_pengguna text,
  add column if not exists peran text,
  add column if not exists tabel text,
  add column if not exists jumlah integer;

create index if not exists idx_audit_log_unit_waktu on public.audit_log (unit_id, created_at desc);

-- Siapa yang sedang bekerja: pengguna login (JWT), atau pengguna yang diteruskan server (header x-josjis-aktor, hanya dari service role).
create or replace function public.audit_aktor(
  out pengguna_id uuid, out auth_id uuid, out nama text, out peran text, out unit_id uuid, out perangkat_id uuid,
  out ip inet, out ua text)
language plpgsql stable security definer set search_path = '' as $$
declare
  c json; h json;
begin
  begin
    c := nullif(current_setting('request.jwt.claims', true), '')::json;
    h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then c := null; h := null;
  end;

  auth_id := auth.uid();
  if auth_id is null and c ->> 'role' = 'service_role' then
    begin
      auth_id := nullif(h ->> 'x-josjis-aktor', '')::uuid;
    exception when others then auth_id := null;
    end;
  end if;

  begin
    ip := nullif(btrim(split_part(coalesce(h ->> 'x-josjis-ip', h ->> 'x-forwarded-for', h ->> 'x-real-ip', ''), ',', 1)), '')::inet;
  exception when others then ip := null;
  end;
  ua := left(coalesce(h ->> 'x-josjis-ua', case when c ->> 'role' = 'service_role' then null else h ->> 'user-agent' end), 400);

  if auth_id is not null then
    select p.id, coalesce(pg.nama, p.username), coalesce(up.role, p.role), p.unit_id
      into pengguna_id, nama, peran, unit_id
    from public.pengguna p
    left join public.pegawai pg on pg.id = p.pegawai_id
    left join public.user_profiles up on up.user_id = p.auth_user_id
    where p.auth_user_id = auth_id
    limit 1;

    if pengguna_id is not null then
      select pr.id into perangkat_id from public.perangkat pr
      where pr.pengguna_id = audit_aktor.pengguna_id and pr.aktif
      order by pr.last_seen_at desc nulls last limit 1;
    end if;
  end if;
end $$;

-- Kolom rahasia tidak ikut tercatat.
create or replace function public.audit_bersih(d jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
  from jsonb_each(coalesce(d, '{}'::jsonb)) e(k, v)
  where k !~* '(secret|password|token|_hash|salt|ciphertext)'
$$;

create or replace function public.audit_modul(t text)
returns text language sql immutable set search_path = '' as $$
  select case
    when t like 'agunan_lunas%' or t in ('serah_terima_agunan_lunas', 'draft_penyerahan_agunan_lunas') then 'Agunan Lunas'
    when t like 'pk%' then 'Data PK'
    when t like 'agunan%' then 'Agunan'
    when t like '%buka_blokir%' then 'Blokiran'
    when t like 'request_order_agunan%' or t like 'siatomic%' or t like 'history_order%' then 'Order Agunan'
    when t like 'raportmu%' or t in ('laporan_agf', 'agf_kurang', 'komitmen_dg2a', 'laporan_upgrade_pilihan', 'target_booking', 'rencana_pipeline', 'cover_ajk') then 'RaportMU'
    when t like 'pending_%' or t like 'migrasi%' or t in ('daftar_migrasi_legal', 'preview_migrasi', 'underlying_lmap') then 'Migrasi & Notaris'
    when t like 'surat_keluar%' then 'Surat'
    when t in ('notaris', 'asuradur', 'unit', 'cabang', 'pegawai', 'mks', 'mks_alihan', 'account_vault', 'master_dokumen', 'document_requirement', 'josjis_pegawai_pengawas', 'dashboard_settings', 'dashboard_electricity_customers') then 'Master Data'
    when t in ('lembur_mka', 'loker', 'loker_keterangan') then 'Operasional'
    else 'Lainnya'
  end
$$;

create or replace function public.audit_label(r jsonb)
returns text language sql immutable set search_path = '' as $$
  select nullif(btrim(coalesce(
    r ->> 'nama_debitur', r ->> 'nama_aplikasi', r ->> 'nama_notaris', r ->> 'nama_asuradur', r ->> 'nama_unit',
    r ->> 'nama', r ->> 'nama_cadeb', r ->> 'nomor_pk', r ->> 'nomor_rekening_pinjaman', r ->> 'rekening_pinjaman',
    r ->> 'rekening', r ->> 'nomor_bast', r ->> 'perihal', r ->> 'judul', '')), '')
$$;

-- Satu baris log per perintah (bukan per baris), supaya impor ribuan baris tetap ringan.
create or replace function public.audit_tabel()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  r_lama jsonb;
  r_baru jsonb;
  contoh jsonb;
  a record;
  v_aksi text;
  v_kerja text;
  v_unit uuid;
  v_obj uuid;
  v_label text;
  v_sebelum jsonb;
  v_sesudah jsonb;
  v_objek text := replace(TG_TABLE_NAME, '_', ' ');
begin
  begin
    if TG_OP = 'INSERT' then
      select count(*) into n from baru;
      if n = 0 then return null; end if;
      select to_jsonb(t) into r_baru from baru t limit 1;
      contoh := r_baru;
      v_aksi := 'TAMBAH'; v_kerja := 'Menambah';
      if n = 1 then v_sesudah := public.audit_bersih(r_baru); end if;
    elsif TG_OP = 'UPDATE' then
      select count(*) into n from baru;
      if n = 0 then return null; end if;
      select to_jsonb(t) into r_baru from baru t limit 1;
      contoh := r_baru;
      v_aksi := 'UBAH'; v_kerja := 'Mengubah';
      if n = 1 then
        select to_jsonb(t) into r_lama from lama t limit 1;
        select jsonb_object_agg(k, r_lama -> k), jsonb_object_agg(k, r_baru -> k)
          into v_sebelum, v_sesudah
        from jsonb_object_keys(r_baru) k
        where k not in ('updated_at', 'diperbarui_at', 'last_seen_at', 'status_diubah_at')
          and (r_lama -> k) is distinct from (r_baru -> k);
        if v_sesudah is null then return null; end if; -- tidak ada yang benar-benar berubah
        v_sebelum := public.audit_bersih(v_sebelum);
        v_sesudah := public.audit_bersih(v_sesudah);
      end if;
    else
      select count(*) into n from lama;
      if n = 0 then return null; end if;
      select to_jsonb(t) into r_lama from lama t limit 1;
      contoh := r_lama;
      v_aksi := 'HAPUS'; v_kerja := 'Menghapus';
      if n = 1 then v_sebelum := public.audit_bersih(r_lama); end if;
    end if;

    select * into a from public.audit_aktor();

    begin v_unit := (contoh ->> 'unit_id')::uuid; exception when others then v_unit := null; end;
    if n = 1 then
      begin v_obj := (contoh ->> 'id')::uuid; exception when others then v_obj := null; end;
      v_label := public.audit_label(contoh);
    end if;

    insert into public.audit_log (
      pengguna_id, perangkat_id, unit_id, aksi, modul, objek_tipe, objek_id, deskripsi,
      data_sebelum, data_sesudah, ip_address, user_agent, status,
      auth_user_id, nama_pengguna, peran, tabel, jumlah)
    values (
      a.pengguna_id, a.perangkat_id, coalesce(v_unit, a.unit_id),
      case when TG_OP = 'INSERT' and n > 20 then 'IMPOR' else v_aksi end,
      public.audit_modul(TG_TABLE_NAME), TG_TABLE_NAME, v_obj,
      case when n = 1 then v_kerja || ' ' || v_objek || coalesce(': ' || v_label, '')
           else v_kerja || ' ' || to_char(n, 'FM999G999G999') || ' baris ' || v_objek end,
      v_sebelum, v_sesudah, a.ip, a.ua, 'BERHASIL',
      a.auth_id, coalesce(a.nama, case when a.auth_id is null then 'Sistem' end), coalesce(a.peran, case when a.auth_id is null then 'SISTEM' end),
      TG_TABLE_NAME, n);
  exception when others then
    -- pencatatan tidak boleh menggagalkan pekerjaan pengguna
    raise warning 'audit_tabel %: %', TG_TABLE_NAME, sqlerrm;
  end;
  return null;
end $$;

-- Pasang ke semua tabel kerja (kecuali tabel log, sesi, dan kunci sementara).
do $$
declare t text;
begin
  for t in
    select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'public' and c.relkind = 'r'
      and c.relname not in ('audit_log', 'pengguna', 'perangkat', 'user_sessions', 'user_profiles', 'pk_form_lock',
                            'pk_section_lock', 'surat_keluar_counter', 'request_buka_blokir_lock_history', 'raportmu_aktif_info')
  loop
    execute format('drop trigger if exists zz_audit_tambah on public.%I', t);
    execute format('drop trigger if exists zz_audit_ubah on public.%I', t);
    execute format('drop trigger if exists zz_audit_hapus on public.%I', t);
    execute format('create trigger zz_audit_tambah after insert on public.%I referencing new table as baru for each statement execute function public.audit_tabel()', t);
    execute format('create trigger zz_audit_ubah after update on public.%I referencing old table as lama new table as baru for each statement execute function public.audit_tabel()', t);
    execute format('create trigger zz_audit_hapus after delete on public.%I referencing old table as lama for each statement execute function public.audit_tabel()', t);
  end loop;
end $$;

-- Catatan dari server (login, logout, aksi akun). Hanya service role.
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
    left(p_ua, 400), case when p_status = 'GAGAL' then 'GAGAL' else 'BERHASIL' end, p_auth_id, v_nama, v_peran, 1);
end $$;

revoke all on function public.catat_aktivitas(uuid, text, text, text, text, jsonb, text, text, uuid) from public, anon, authenticated;
grant execute on function public.catat_aktivitas(uuid, text, text, text, text, jsonb, text, text, uuid) to service_role;
revoke all on function public.audit_tabel() from public, anon, authenticated;
revoke all on function public.audit_aktor() from public, anon, authenticated;

-- Simpan 3 bulan, setelah itu hapus permanen (setiap hari pukul 00.10 WIB).
select cron.unschedule('hapus-audit-log-lama') where exists (select 1 from cron.job where jobname = 'hapus-audit-log-lama');
select cron.schedule('hapus-audit-log-lama', '10 17 * * *', $$delete from public.audit_log where created_at < now() - interval '3 months'$$);
