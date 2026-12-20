-- Data pinjaman aktif RaportMU (JKK 1 dan JKK 2, seluruh kolom) dan sinkron ke Data PK.
-- Hanya menambah tabel dan fungsi baru. Kol > 1, Easy Call, dan Booking tidak memakai tabel ini.

/* ---------- tabel ---------- */

-- satu baris: keterangan RaportMU terbaru yang tersimpan; judul = nama semua kolom, berurutan
create table if not exists public.raportmu_aktif_info (
  satu boolean primary key default true check (satu),
  file_id text not null,
  posisi date not null,
  nama_file text not null,
  judul jsonb not null,
  jumlah integer not null,
  mks_asing text[] not null default '{}',
  diperbarui_at timestamptz not null default now()
);

-- satu baris tiap pinjaman; data = isi seluruh kolom, urutannya sama dengan raportmu_aktif_info.judul
create table if not exists public.raportmu_aktif (
  id bigint generated always as identity primary key,
  unit_id uuid not null references public.unit (id),
  mks_id uuid references public.mks (id) on delete set null,
  rekening text not null,
  nomor_aplikasi text,
  nama text,
  nama_mks text,
  data jsonb not null
);
create index if not exists raportmu_aktif_unit_idx on public.raportmu_aktif (unit_id);
create index if not exists raportmu_aktif_mks_idx on public.raportmu_aktif (mks_id);
create index if not exists raportmu_aktif_rekening_idx on public.raportmu_aktif (rekening);
create index if not exists raportmu_aktif_aplikasi_idx on public.raportmu_aktif (nomor_aplikasi);

/* ---------- hak akses: Admin semua, MKS hanya debiturnya sendiri, tidak ada yang bisa mengubah dari browser ---------- */

alter table public.raportmu_aktif_info enable row level security;
alter table public.raportmu_aktif enable row level security;
revoke all on public.raportmu_aktif_info, public.raportmu_aktif from anon, authenticated;
grant select on public.raportmu_aktif_info, public.raportmu_aktif to authenticated;
grant select, insert, update, delete on public.raportmu_aktif_info, public.raportmu_aktif to service_role;

drop policy if exists raportmu_aktif_baca on public.raportmu_aktif;
create policy raportmu_aktif_baca on public.raportmu_aktif for select to authenticated
  using ((select public.is_active_admin()) or mks_id = (select public.raportmu_current_mks_id()));
drop policy if exists raportmu_aktif_info_baca on public.raportmu_aktif_info;
create policy raportmu_aktif_info_baca on public.raportmu_aktif_info for select to authenticated
  using ((select public.is_active_admin()) or (select public.raportmu_current_mks_id()) is not null);

/* ---------- simpan (dipanggil server saat Admin mengunggah) ---------- */

-- Mengganti seluruh isi hanya bila tanggal datanya sama atau lebih baru dari yang tersimpan.
create or replace function public.raportmu_simpan_aktif(
  p_file_id text, p_posisi date, p_nama_file text, p_judul jsonb, p_baris jsonb
) returns jsonb language plpgsql set search_path to '' as $$
declare v_kini date; v_jumlah integer; v_asing text[];
begin
  perform pg_advisory_xact_lock(hashtext('raportmu_aktif'));
  if p_posisi is null or jsonb_typeof(p_baris) is distinct from 'array' or jsonb_array_length(p_baris) = 0 then
    raise exception 'Data RaportMU kosong atau tidak sesuai.';
  end if;

  select posisi into v_kini from public.raportmu_aktif_info;
  if v_kini > p_posisi then
    return jsonb_build_object('tersimpan', false, 'posisi', v_kini);
  end if;

  delete from public.raportmu_aktif where true;
  with baris as (
    select b.value as d, b.ordinality as urut,
      lower(btrim(regexp_replace(b.value ->> 3, '\s+', ' ', 'g'))) as nama_unit,
      lower(btrim(regexp_replace(coalesce(b.value ->> 30, ''), '\s+', ' ', 'g'))) as nama_mks
    from jsonb_array_elements(p_baris) with ordinality b
  ), petugas as (
    select pg.unit_id, lower(btrim(regexp_replace(pg.nama, '\s+', ' ', 'g'))) as nama, (array_agg(m.id))[1] as id
    from public.mks m join public.pegawai pg on pg.id = m.pegawai_id
    group by 1, 2 having count(*) = 1
  )
  insert into public.raportmu_aktif (unit_id, mks_id, rekening, nomor_aplikasi, nama, nama_mks, data)
  select u.id, p.id, btrim(b.d ->> 5),
    nullif(upper(regexp_replace(coalesce(b.d ->> 43, ''), '\s+', '', 'g')), ''),
    btrim(b.d ->> 6), btrim(b.d ->> 30), b.d
  from baris b
  join public.unit u on lower(u.nama_unit) = b.nama_unit
  left join petugas p on p.unit_id = u.id and p.nama = b.nama_mks
  order by b.urut;
  get diagnostics v_jumlah = row_count;
  if v_jumlah <> jsonb_array_length(p_baris) then
    raise exception 'Ada baris yang unitnya tidak dikenal (% dari % baris tersimpan).', v_jumlah, jsonb_array_length(p_baris);
  end if;

  select coalesce(array_agg(distinct coalesce(nullif(nama_mks, ''), '(nama MKS kosong)')), '{}')
    into v_asing from public.raportmu_aktif where mks_id is null;
  insert into public.raportmu_aktif_info as i (satu, file_id, posisi, nama_file, judul, jumlah, mks_asing, diperbarui_at)
  values (true, p_file_id, p_posisi, p_nama_file, p_judul, v_jumlah, v_asing, now())
  on conflict (satu) do update set file_id = excluded.file_id, posisi = excluded.posisi, nama_file = excluded.nama_file,
    judul = excluded.judul, jumlah = excluded.jumlah, mks_asing = excluded.mks_asing, diperbarui_at = excluded.diperbarui_at;
  return jsonb_build_object('tersimpan', true, 'posisi', p_posisi, 'jumlah', v_jumlah, 'mks_asing', to_jsonb(v_asing));
end $$;
revoke all on function public.raportmu_simpan_aktif(text, date, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.raportmu_simpan_aktif(text, date, text, jsonb, jsonb) to service_role;

/* ---------- sinkron ke Data PK ---------- */

-- Mengisi kolom PK yang masih kosong. Isian yang sudah ada tidak pernah ditimpa.
-- p_pk_id: satu PK; tanpa itu seluruh PK di p_unit_id. p_simpan = false hanya menghitung (pratinjau).
-- Berjalan dengan hak pengguna (RLS): MKS hanya PK miliknya yang belum dikunci.
create or replace function public.pk_sinkron_raportmu(
  p_unit_id uuid default null, p_pk_id uuid default null, p_simpan boolean default false
) returns jsonb language plpgsql security invoker set search_path to '' as $$
declare
  r public.pk%rowtype; a record; d jsonb; isi jsonb; v_hp text; v_status text; v_n integer;
  v_admin boolean := public.is_active_admin(); v_posisi date; hasil jsonb := '[]';
begin
  if p_unit_id is null and p_pk_id is null then raise exception 'Unit atau PK belum dipilih.'; end if;
  select posisi into v_posisi from public.raportmu_aktif_info;
  if v_posisi is null then return jsonb_build_object('posisi', null, 'hasil', hasil); end if;

  for r in
    select * from public.pk p
    where (p_pk_id is null or p.id = p_pk_id) and (p_unit_id is null or p.unit_id = p_unit_id)
    order by p.nama_debitur
  loop
    isi := '{}';
    -- rekening pinjaman; nomor aplikasi hanya dipakai bila rekeningnya belum diisi
    select count(*) over () as n, x.nama, x.data into a from public.raportmu_aktif x
    where case when nullif(btrim(r.rekening_kredit), '') is not null
      then x.rekening = regexp_replace(r.rekening_kredit, '\D', '', 'g')
      else x.nomor_aplikasi = nullif(upper(regexp_replace(r.nomor_aplikasi, '\s+', '', 'g')), '') end
    limit 1;

    if not found then v_status := 'TIDAK_ADA';
    elsif a.n > 1 then v_status := 'GANDA';
    elsif upper(btrim(regexp_replace(r.nama_debitur, '\s+', ' ', 'g'))) is distinct from upper(btrim(regexp_replace(a.nama, '\s+', ' ', 'g')))
      then v_status := 'NAMA_BEDA';
    else
      d := a.data;
      v_hp := regexp_replace(coalesce(d ->> 51, ''), '\D', '', 'g');
      v_hp := case when v_hp ~ '^628\d{7,11}$' then '0' || substr(v_hp, 3) when v_hp ~ '^8\d{7,11}$' then '0' || v_hp
                   when v_hp ~ '^08\d{7,11}$' then v_hp end;
      isi := jsonb_strip_nulls(jsonb_build_object(
        'cif', case when nullif(btrim(r.cif), '') is null and d ->> 36 ~ '^[1-9]\d{5,}$' then d ->> 36 end,
        'nomor_handphone', case when nullif(btrim(r.nomor_handphone), '') is null then v_hp end,
        'rekening_tabungan', case when nullif(btrim(r.rekening_tabungan), '') is null and d ->> 25 ~ '^[1-9]\d{8,}$' then d ->> 25 end,
        'rekening_kredit', case when nullif(btrim(r.rekening_kredit), '') is null and d ->> 5 ~ '^[1-9]\d{8,}$' then d ->> 5 end,
        'nomor_aplikasi', case when nullif(btrim(r.nomor_aplikasi), '') is null then nullif(upper(regexp_replace(coalesce(d ->> 43, ''), '\s+', '', 'g')), '') end,
        'jenis_pengajuan_kredit', case when nullif(btrim(r.jenis_pengajuan_kredit), '') is null and upper(btrim(d ->> 14)) in ('KUM', 'KUR') then upper(btrim(d ->> 14)) end,
        'limit_kredit', case when r.limit_kredit is null and jsonb_typeof(d -> 7) = 'number' and (d ->> 7)::numeric > 0 then round((d ->> 7)::numeric * 1000000) end,
        'jangka_waktu', case when r.jangka_waktu is null and jsonb_typeof(d -> 37) = 'number' and (d ->> 37)::numeric between 1 and 600 then round((d ->> 37)::numeric) end,
        'angsuran_kredit', case when r.angsuran_kredit is null and jsonb_typeof(d -> 19) = 'number' and (d ->> 19)::numeric > 0 then round((d ->> 19)::numeric, 2) end,
        -- PK adendum: tanggal cair bisa milik PK sebelumnya, jadi tidak dipakai
        'tanggal_pk', case when r.tanggal_pk is null and coalesce(nullif(btrim(r.addendum_ke), ''), '0') = '0' and d ->> 15 ~ '^\d{4}-\d\d-\d\d' then left(d ->> 15, 10) end,
        'alamat_jalan', case when nullif(btrim(r.alamat_jalan), '') is null then nullif(btrim(d ->> 52), '') end
      ));
      if isi = '{}' then v_status := 'LENGKAP';
      elsif r.dikunci is true and not v_admin then v_status := 'TERKUNCI';
      else v_status := 'BISA';
      end if;
    end if;

    if v_status = 'BISA' and p_simpan then
      begin
        update public.pk p set
          cif = coalesce(nullif(btrim(p.cif), ''), isi ->> 'cif'),
          nomor_handphone = coalesce(nullif(btrim(p.nomor_handphone), ''), isi ->> 'nomor_handphone'),
          rekening_tabungan = coalesce(nullif(btrim(p.rekening_tabungan), ''), isi ->> 'rekening_tabungan'),
          rekening_kredit = coalesce(nullif(btrim(p.rekening_kredit), ''), isi ->> 'rekening_kredit'),
          nomor_aplikasi = coalesce(nullif(btrim(p.nomor_aplikasi), ''), isi ->> 'nomor_aplikasi'),
          jenis_pengajuan_kredit = coalesce(nullif(btrim(p.jenis_pengajuan_kredit), ''), isi ->> 'jenis_pengajuan_kredit'),
          limit_kredit = coalesce(p.limit_kredit, (isi ->> 'limit_kredit')::numeric),
          jangka_waktu = coalesce(p.jangka_waktu, (isi ->> 'jangka_waktu')::integer),
          angsuran_kredit = coalesce(p.angsuran_kredit, (isi ->> 'angsuran_kredit')::numeric),
          tanggal_pk = coalesce(p.tanggal_pk, (isi ->> 'tanggal_pk')::date),
          alamat_jalan = coalesce(nullif(btrim(p.alamat_jalan), ''), isi ->> 'alamat_jalan'),
          updated_at = now()
        where p.id = r.id;
        get diagnostics v_n = row_count;
        v_status := case when v_n = 1 then 'TERISI' else 'TERKUNCI' end;
      exception when unique_violation then v_status := 'DUPLIKAT';
      end;
    end if;
    hasil := hasil || jsonb_build_object('id', r.id, 'nama', r.nama_debitur, 'nomor_pk', r.nomor_pk, 'status', v_status, 'isi', isi);
  end loop;
  return jsonb_build_object('posisi', v_posisi, 'hasil', hasil);
end $$;
revoke all on function public.pk_sinkron_raportmu(uuid, uuid, boolean) from public, anon;
grant execute on function public.pk_sinkron_raportmu(uuid, uuid, boolean) to authenticated;
