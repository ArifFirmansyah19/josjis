-- Rencana Pipeline KUM/KUR per bulan, dan hak baca Pengawas untuk unitnya sendiri.

create or replace function public.pengawas_unit_saya()
returns uuid language sql stable security definer set search_path to '' as $$
  select p.unit_id
  from public.pengguna p
  join public.user_profiles up on up.user_id = p.auth_user_id
  join public.pegawai pg on pg.id = p.pegawai_id
  where p.auth_user_id = (select auth.uid())
    and p.aktif is true
    and upper(p.role) = 'PENGAWAS'
    and upper(up.role) = 'PENGAWAS'
    and upper(up.status) = 'AKTIF'
    and pg.aktif is true
  limit 1
$$;
revoke all on function public.pengawas_unit_saya() from public, anon;
grant execute on function public.pengawas_unit_saya() to authenticated;

create table public.rencana_pipeline (
  id uuid primary key default gen_random_uuid(),
  bulan date not null,
  unit_id uuid not null references public.unit(id),
  mks_id uuid not null references public.mks(id),
  nama_sgp text not null,
  nama_cadeb text not null check (btrim(nama_cadeb) <> '' and length(nama_cadeb) <= 120),
  nik_cadeb text not null check (nik_cadeb ~ '^\d{16}$'),
  produk text not null check (produk in ('KUM', 'KUR')),
  limit_kredit bigint not null check (limit_kredit between 1000000 and 100000000000),
  tanggal_rencana date not null,
  segmen text not null check (segmen in ('PERDAGANGAN', 'TELCO', 'WARUNG&JASA', 'PASAR', 'PERTANIAN&PERKEBUNAN', 'PERIKANAN', 'OIL&GAS', 'LOGISTIK')),
  progress text not null check (progress in ('Collect Data', 'OTS', 'Scoring', 'SPPK', 'Booking', 'Batal')),
  keterangan text not null check (keterangan in ('NEW', 'TOP UP')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rencana_pipeline_bulan_unit on public.rencana_pipeline (bulan, unit_id);
create index rencana_pipeline_mks on public.rencana_pipeline (mks_id);
create index rencana_pipeline_unit on public.rencana_pipeline (unit_id);

create or replace function public.bulan_pipeline_kini()
returns date language sql stable set search_path to '' as $$
  select date_trunc('month', now() at time zone 'Asia/Jakarta')::date
$$;
revoke all on function public.bulan_pipeline_kini() from public, anon;
grant execute on function public.bulan_pipeline_kini() to authenticated;

-- Bulan, unit, dan nama SGP ditentukan database. Akun MKS selalu tercatat atas namanya sendiri.
create or replace function public.rencana_pipeline_isi()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  v_mks uuid := public.raportmu_current_mks_id();
begin
  if v_mks is not null then
    new.mks_id := v_mks;
  end if;
  if tg_op = 'INSERT' then
    new.bulan := public.bulan_pipeline_kini();
    new.created_by := auth.uid();
    new.created_at := now();
  else
    new.bulan := old.bulan;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.unit_id := old.unit_id;
    new.nama_sgp := old.nama_sgp;
  end if;
  if tg_op = 'INSERT' or new.mks_id is distinct from old.mks_id then
    select pg.unit_id, upper(btrim(pg.nama)) into new.unit_id, new.nama_sgp
    from public.mks m join public.pegawai pg on pg.id = m.pegawai_id
    where m.id = new.mks_id and pg.aktif is true and pg.unit_id is not null;
    if not found then
      raise exception 'SGP tidak ditemukan atau tidak aktif.' using errcode = '22023';
    end if;
  end if;
  new.nama_cadeb := upper(btrim(regexp_replace(new.nama_cadeb, '\s+', ' ', 'g')));
  new.updated_at := now();
  return new;
end
$$;
revoke all on function public.rencana_pipeline_isi() from public, anon, authenticated;

create trigger rencana_pipeline_isi before insert or update on public.rencana_pipeline
for each row execute function public.rencana_pipeline_isi();

alter table public.rencana_pipeline enable row level security;
revoke all on public.rencana_pipeline from anon, authenticated;
grant select, insert, update, delete on public.rencana_pipeline to authenticated;

create policy rencana_pipeline_baca on public.rencana_pipeline for select to authenticated using (
  (select public.is_active_admin())
  or mks_id = (select public.raportmu_current_mks_id())
  or unit_id = (select public.pengawas_unit_saya())
);
-- hanya bulan berjalan yang bisa diisi, diubah, atau dihapus
create policy rencana_pipeline_tambah on public.rencana_pipeline for insert to authenticated with check (
  bulan = (select public.bulan_pipeline_kini()) and (
    (select public.is_active_admin())
    or mks_id = (select public.raportmu_current_mks_id())
    or unit_id = (select public.pengawas_unit_saya())
  )
);
create policy rencana_pipeline_ubah on public.rencana_pipeline for update to authenticated using (
  bulan = (select public.bulan_pipeline_kini()) and (
    (select public.is_active_admin())
    or mks_id = (select public.raportmu_current_mks_id())
    or unit_id = (select public.pengawas_unit_saya())
  )
) with check (
  bulan = (select public.bulan_pipeline_kini()) and (
    (select public.is_active_admin())
    or mks_id = (select public.raportmu_current_mks_id())
    or unit_id = (select public.pengawas_unit_saya())
  )
);
create policy rencana_pipeline_hapus on public.rencana_pipeline for delete to authenticated using (
  bulan = (select public.bulan_pipeline_kini()) and (
    (select public.is_active_admin())
    or mks_id = (select public.raportmu_current_mks_id())
    or unit_id = (select public.pengawas_unit_saya())
  )
);

-- Pengawas: melihat unit, pegawai, MKS, dan RaportMU unitnya sendiri
create policy pengawas_baca_unit on public.unit for select to authenticated
  using (id = (select public.pengawas_unit_saya()));
create policy pengawas_baca_pegawai on public.pegawai for select to authenticated
  using (unit_id = (select public.pengawas_unit_saya()));
create policy pengawas_baca_mks on public.mks for select to authenticated
  using ((select public.pengawas_unit_saya()) is not null and exists (
    select 1 from public.pegawai pg where pg.id = mks.pegawai_id and pg.unit_id = (select public.pengawas_unit_saya())
  ));
create policy pengawas_baca_raportmu_aktif on public.raportmu_aktif for select to authenticated
  using (unit_id = (select public.pengawas_unit_saya()));
create policy pengawas_baca_raportmu_info on public.raportmu_aktif_info for select to authenticated
  using ((select public.pengawas_unit_saya()) is not null);

-- Pengawas: menandai kategori di Laporan Upgrade unitnya sendiri
create policy pengawas_baca_upgrade on public.laporan_upgrade_pilihan for select to authenticated
  using (unit_id = (select public.pengawas_unit_saya()));
create policy pengawas_tambah_upgrade on public.laporan_upgrade_pilihan for insert to authenticated
  with check (unit_id = (select public.pengawas_unit_saya()) and exists (
    select 1 from public.raportmu_hasil h where h.id = record_id and h.unit_id = laporan_upgrade_pilihan.unit_id
  ));
create policy pengawas_ubah_upgrade on public.laporan_upgrade_pilihan for update to authenticated
  using (unit_id = (select public.pengawas_unit_saya()))
  with check (unit_id = (select public.pengawas_unit_saya()) and exists (
    select 1 from public.raportmu_hasil h where h.id = record_id and h.unit_id = laporan_upgrade_pilihan.unit_id
  ));
