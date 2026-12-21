-- Upgrade terpadu: Kol > 1, Easy Call (Sudah DG to 2A dan Potensi DG H+1), AGF Cukup Belum Posting,
-- dan AGF Kurang Belum Posting dianggap satu debitur per nomor rekening pinjaman.
-- Upgrade di salah satu tempat ikut tercatat di tempat lain.

-- AGF Cukup: status Easy Call dan upgrade lain (dari Laporan Upgrade)
alter table public.laporan_agf drop constraint if exists laporan_agf_status_check;
alter table public.laporan_agf add constraint laporan_agf_status_check
  check (status = any (array['BELUM_UPGRADE', 'PENDEBETAN_AGF', 'EASYCALL', 'UPGRADE_LAIN']));
alter table public.laporan_agf add column if not exists kategori_upgrade text;

-- Pengawas membaca AGF Cukup unitnya (untuk tunggakan dan status di Laporan Upgrade)
drop policy if exists laporan_agf_pengawas_baca on public.laporan_agf;
create policy laporan_agf_pengawas_baca on public.laporan_agf
  for select to authenticated using (unit_id = (select public.pengawas_unit_saya()));

create or replace function public._norm_rek(p text)
returns text language sql immutable set search_path to '' as $$
  select regexp_replace(coalesce(p, ''), '\D', '', 'g')
$$;

-- Pendebetan AGF / Easy Call: versi NPL untuk KUR kol 3 ke atas
create or replace function public._kategori_baris(p_kategori text, p_kol text, p_produk text)
returns text language plpgsql immutable set search_path to '' as $$
declare
  v_dasar text := regexp_replace(coalesce(p_kategori, ''), '^NPL_', '');
  v_npl_kur boolean := upper(btrim(coalesce(p_kol, ''))) ~ '^0?[345]' and upper(coalesce(p_produk, '')) like '%KUR%';
begin
  if p_kategori is null then return null; end if;
  if v_dasar in ('DEBET_AGF', 'EASYCALL') then
    return case when v_npl_kur then 'NPL_' || v_dasar else v_dasar end;
  end if;
  return p_kategori;
end $$;

create or replace function public._status_agf_dari(p_kategori text)
returns text language sql immutable set search_path to '' as $$
  select case
    when p_kategori is null then 'BELUM_UPGRADE'
    when regexp_replace(p_kategori, '^NPL_', '') = 'DEBET_AGF' then 'PENDEBETAN_AGF'
    when regexp_replace(p_kategori, '^NPL_', '') = 'EASYCALL' then 'EASYCALL'
    else 'UPGRADE_LAIN'
  end
$$;

/*
 * Simpan satu upgrade untuk debitur (nomor rekening) di semua tempat sekaligus.
 * p_kategori: kategori Laporan Upgrade, null = belum upgrade.
 * p_sumber 'AGF_KURANG': status AGF Kurang sudah disimpan pemanggil, tidak diubah lagi.
 * p_timpa false: hanya mengisi yang belum punya upgrade.
 */
create or replace function public.upgrade_terpadu(
  p_unit_id uuid, p_rekening text[], p_kategori text, p_sumber text default null, p_timpa boolean default true)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_reks text[];
  v_hari date := (now() at time zone 'Asia/Jakarta')::date;
  v_kode text;
  v_agf integer := 0;
  v_kurang integer := 0;
  v_pilihan integer := 0;
begin
  if not (public.is_active_admin() or p_unit_id = public.pengawas_unit_saya()) then
    raise exception 'Akses ditolak: hanya Admin atau Pengawas unit ini.' using errcode = '42501';
  end if;
  if p_kategori is not null and p_kategori <> all (array['UP_TO_1', 'RESTRU', 'DEBET_AGF', 'EASYCALL', 'LUNAS',
      'NPL_DOWN_TO_03', 'NPL_UP_TO_2', 'NPL_LUNAS_SUBRO', 'NPL_RESTRU', 'NPL_UP_TO_1', 'NPL_DEBET_AGF', 'NPL_EASYCALL', 'NPL_LUNAS']) then
    raise exception 'Kategori upgrade tidak dikenal.' using errcode = '22023';
  end if;

  select array_agg(distinct public._norm_rek(x)) into v_reks
    from unnest(coalesce(p_rekening, '{}')) x where public._norm_rek(x) <> '';
  if v_reks is null then
    return jsonb_build_object('agf_cukup', 0, 'agf_kurang', 0, 'laporan_upgrade', 0);
  end if;
  select kode_unit into v_kode from public.unit where id = p_unit_id;

  update public.laporan_agf a
     set status = public._status_agf_dari(p_kategori),
         kategori_upgrade = public._kategori_baris(p_kategori, a.kol, a.jenis_kredit),
         status_diubah_at = now()
   where a.unit_id = p_unit_id
     and public._norm_rek(a.rekening_pinjaman) = any (v_reks)
     and (p_timpa or p_kategori is null or a.status = 'BELUM_UPGRADE');
  get diagnostics v_agf = row_count;

  if coalesce(p_sumber, '') <> 'AGF_KURANG' then
    update public.agf_kurang k
       set status = case when p_kategori is null
                         then (case when k.status = 'UPGRADE KOL 1' then null else k.status end)
                         else 'UPGRADE KOL 1' end
     where k.tanggal = v_hari and k.unit_kode = v_kode
       and public._norm_rek(k.rekening) = any (v_reks)
       and (p_timpa or p_kategori is null or k.status is null);
    get diagnostics v_kurang = row_count;
  end if;

  insert into public.laporan_upgrade_pilihan
    (unit_id, tanggal_data, sumber_data, record_id, row_index, kategori, perlu_diperiksa, updated_at)
  select h.unit_id, h.tanggal_data, h.jenis_data, h.id, (e.urut - 1)::integer,
         public._kategori_baris(p_kategori, e.isi ->> 11, e.isi ->> 14), false, now()
    from public.raportmu_hasil h
    cross join lateral jsonb_array_elements(h.data) with ordinality e(isi, urut)
   where h.unit_id = p_unit_id
     and (h.jenis_data = 'DUA_A' or (h.jenis_data = 'EASYCALL' and h.tanggal_data = v_hari))
     and public._norm_rek(e.isi ->> 5) = any (v_reks)
     and (p_timpa or p_kategori is null or not exists (
           select 1 from public.laporan_upgrade_pilihan p
            where p.record_id = h.id and p.row_index = (e.urut - 1)::integer and p.kategori is not null))
  on conflict (record_id, row_index) do update
     set kategori = excluded.kategori, perlu_diperiksa = false, updated_at = now();
  get diagnostics v_pilihan = row_count;

  return jsonb_build_object('agf_cukup', v_agf, 'agf_kurang', v_kurang, 'laporan_upgrade', v_pilihan);
end $$;
revoke all on function public.upgrade_terpadu(uuid, text[], text, text, boolean) from public, anon;
grant execute on function public.upgrade_terpadu(uuid, text[], text, text, boolean) to authenticated;

/*
 * Isi yang masih kosong dari upgrade di tempat lain (dipakai setelah unggah data baru).
 * Tidak menimpa pilihan yang sudah ada, termasuk yang sengaja dikosongkan.
 */
create or replace function public._isi_upgrade_kosong(p_unit_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_hari date := (now() at time zone 'Asia/Jakarta')::date;
  v_kode text;
begin
  select kode_unit into v_kode from public.unit where id = p_unit_id;

  create temp table if not exists pg_temp._upg (rek text primary key, kategori text) on commit drop;
  truncate pg_temp._upg;

  -- 1. pilihan Laporan Upgrade (terbaru), 2. AGF Cukup, 3. AGF Kurang
  insert into pg_temp._upg (rek, kategori)
  select distinct on (public._norm_rek(e.isi ->> 5)) public._norm_rek(e.isi ->> 5), p.kategori
    from public.laporan_upgrade_pilihan p
    join public.raportmu_hasil h on h.id = p.record_id
    cross join lateral (select h.data -> p.row_index as isi) e
   where h.unit_id = p_unit_id and p.kategori is not null and not p.perlu_diperiksa
     and (h.jenis_data = 'DUA_A' or (h.jenis_data = 'EASYCALL' and h.tanggal_data = v_hari))
     and public._norm_rek(e.isi ->> 5) <> ''
   order by public._norm_rek(e.isi ->> 5), p.updated_at desc
  on conflict do nothing;

  insert into pg_temp._upg (rek, kategori)
  select public._norm_rek(a.rekening_pinjaman),
         coalesce(a.kategori_upgrade, case a.status when 'EASYCALL' then 'EASYCALL' else 'DEBET_AGF' end)
    from public.laporan_agf a
   where a.unit_id = p_unit_id and a.status <> 'BELUM_UPGRADE'
  on conflict do nothing;

  insert into pg_temp._upg (rek, kategori)
  select public._norm_rek(k.rekening), 'DEBET_AGF'
    from public.agf_kurang k
   where k.unit_kode = v_kode and k.tanggal = v_hari and k.status = 'UPGRADE KOL 1'
  on conflict do nothing;

  insert into public.laporan_upgrade_pilihan
    (unit_id, tanggal_data, sumber_data, record_id, row_index, kategori, perlu_diperiksa, updated_at)
  select h.unit_id, h.tanggal_data, h.jenis_data, h.id, (e.urut - 1)::integer,
         public._kategori_baris(u.kategori, e.isi ->> 11, e.isi ->> 14), false, now()
    from public.raportmu_hasil h
    cross join lateral jsonb_array_elements(h.data) with ordinality e(isi, urut)
    join pg_temp._upg u on u.rek = public._norm_rek(e.isi ->> 5)
   where h.unit_id = p_unit_id
     and (h.jenis_data = 'DUA_A' or (h.jenis_data = 'EASYCALL' and h.tanggal_data = v_hari))
  on conflict (record_id, row_index) do nothing;

  -- AGF Cukup yang belum pernah diubah statusnya
  update public.laporan_agf a
     set status = public._status_agf_dari(u.kategori),
         kategori_upgrade = public._kategori_baris(u.kategori, a.kol, a.jenis_kredit)
    from pg_temp._upg u
   where a.unit_id = p_unit_id and a.status = 'BELUM_UPGRADE' and a.status_diubah_at is null
     and u.rek = public._norm_rek(a.rekening_pinjaman);

  -- AGF Kurang yang belum diisi
  update public.agf_kurang k
     set status = 'UPGRADE KOL 1'
    from pg_temp._upg u
   where k.unit_kode = v_kode and k.tanggal = v_hari and k.status is null
     and u.rek = public._norm_rek(k.rekening);
end $$;
revoke all on function public._isi_upgrade_kosong(uuid) from public, anon, authenticated;

create or replace function public.trg_isi_upgrade_kosong()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_unit uuid;
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  for v_unit in select id from public.unit where status = 'AKTIF' loop
    perform public._isi_upgrade_kosong(v_unit);
  end loop;
  return null;
end $$;
revoke all on function public.trg_isi_upgrade_kosong() from public, anon, authenticated;

drop trigger if exists isi_upgrade_kosong on public.raportmu_hasil;
create trigger isi_upgrade_kosong after insert or update of data on public.raportmu_hasil
  for each statement execute function public.trg_isi_upgrade_kosong();
drop trigger if exists isi_upgrade_kosong on public.laporan_agf;
create trigger isi_upgrade_kosong after insert on public.laporan_agf
  for each statement execute function public.trg_isi_upgrade_kosong();
drop trigger if exists isi_upgrade_kosong on public.agf_kurang;
create trigger isi_upgrade_kosong after insert on public.agf_kurang
  for each statement execute function public.trg_isi_upgrade_kosong();

-- satukan data yang sudah ada hari ini
do $$
declare v_unit uuid;
begin
  for v_unit in select id from public.unit where status = 'AKTIF' loop
    perform public._isi_upgrade_kosong(v_unit);
  end loop;
end $$;
