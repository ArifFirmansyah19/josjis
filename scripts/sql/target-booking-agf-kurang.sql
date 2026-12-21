-- Target booking per bulan (unit dan tiap SGP/MKS), dan data harian AGF Kurang.

create table public.target_booking (
  bulan date not null check (extract(day from bulan) = 1),
  unit_kode text not null check (unit_kode in ('JKK1', 'JKK2')),
  nama_sgp text not null default '', -- kosong: target unit
  target_juta numeric(12, 2) not null check (target_juta >= 0 and target_juta <= 1000000),
  diubah_oleh uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (bulan, unit_kode, nama_sgp)
);
alter table public.target_booking enable row level security;
revoke all on public.target_booking from anon, authenticated;
grant select, insert, update, delete on public.target_booking to authenticated;
create policy target_booking_admin on public.target_booking for all to authenticated
  using ((select public.is_active_admin())) with check ((select public.is_active_admin()));
create policy target_booking_pengawas on public.target_booking for select to authenticated
  using (unit_kode = (select u.kode_unit from public.unit u where u.id = (select public.pengawas_unit_saya())));
-- MKS hanya melihat target unit dan targetnya sendiri
create policy target_booking_mks on public.target_booking for select to authenticated
  using (
    unit_kode = (select u.kode_unit from public.unit u where u.id = (select public.pk_unit_mks_saya()))
    and (nama_sgp = '' or nama_sgp = (select public.mks_nama_saya()))
  );

create table public.agf_kurang (
  id bigint generated always as identity primary key,
  tanggal date not null default ((now() at time zone 'Asia/Jakarta')::date),
  unit_kode text not null check (unit_kode in ('JKK1', 'JKK2')),
  urut int not null,
  rekening text not null,
  data jsonb not null check (jsonb_typeof(data) = 'array'),
  status text check (status in ('UPGRADE KOL 1', 'STAY KOL 2A')),
  keterangan text check (length(keterangan) <= 500),
  nama_file text,
  diubah_oleh uuid,
  updated_at timestamptz not null default now(),
  unique (tanggal, unit_kode, rekening)
);
create index agf_kurang_tanggal_unit on public.agf_kurang (tanggal, unit_kode, urut);
alter table public.agf_kurang enable row level security;
revoke all on public.agf_kurang from anon, authenticated;
grant select on public.agf_kurang to authenticated;
grant update (status, keterangan) on public.agf_kurang to authenticated;
create or replace function public.agf_kurang_catat()
returns trigger language plpgsql set search_path to '' as $$
begin
  new.keterangan := nullif(btrim(new.keterangan), '');
  new.diubah_oleh := auth.uid();
  new.updated_at := now();
  return new;
end $$;
create trigger agf_kurang_catat before update on public.agf_kurang for each row execute function public.agf_kurang_catat();
-- hanya data hari ini (WIB) yang terlihat; lewat 00.00 otomatis kosong
create policy agf_kurang_baca on public.agf_kurang for select to authenticated
  using ((select public.is_active_admin()) and tanggal = (now() at time zone 'Asia/Jakarta')::date);
create policy agf_kurang_ubah on public.agf_kurang for update to authenticated
  using ((select public.is_active_admin()) and tanggal = (now() at time zone 'Asia/Jakarta')::date)
  with check ((select public.is_active_admin()) and tanggal = (now() at time zone 'Asia/Jakarta')::date);

/*
 * Impor file AGF Kurang hari ini: p_baris = [{unit, rekening, data}], hanya baris JKK 1 dan JKK 2.
 * Unit yang ada di file diganti isinya; isian status dan keterangan dengan rekening yang sama tetap dipakai.
 */
create or replace function public.agf_kurang_impor(p_nama_file text, p_baris jsonb)
returns int language plpgsql security definer set search_path to '' as $$
declare
  v_hari date := (now() at time zone 'Asia/Jakarta')::date;
  v_unit text[];
  v_n int;
begin
  if not public.is_active_admin() then
    raise exception 'Khusus Admin.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_baris) <> 'array' or jsonb_array_length(p_baris) = 0 or jsonb_array_length(p_baris) > 5000 then
    raise exception 'Isi file tidak sesuai.' using errcode = '22023';
  end if;
  select array_agg(distinct b->>'unit') into v_unit from jsonb_array_elements(p_baris) b;
  if not v_unit <@ array['JKK1', 'JKK2'] then
    raise exception 'Unit tidak dikenal.' using errcode = '22023';
  end if;

  delete from public.agf_kurang where tanggal < v_hari;
  delete from public.agf_kurang a
  where a.tanggal = v_hari and a.unit_kode = any(v_unit)
    and not exists (select 1 from jsonb_array_elements(p_baris) b where b->>'unit' = a.unit_kode and b->>'rekening' = a.rekening);

  -- isian AX/AY dari file dipakai bila di aplikasi belum diisi
  insert into public.agf_kurang (tanggal, unit_kode, urut, rekening, data, status, keterangan, nama_file, diubah_oleh)
  select v_hari, b->>'unit', (n - 1)::int, b->>'rekening', b->'data',
    case when b->>'status' in ('UPGRADE KOL 1', 'STAY KOL 2A') then b->>'status' end,
    nullif(left(btrim(b->>'keterangan'), 500), ''),
    left(p_nama_file, 200), auth.uid()
  from jsonb_array_elements(p_baris) with ordinality as x(b, n)
  on conflict (tanggal, unit_kode, rekening) do update
    set urut = excluded.urut, data = excluded.data, nama_file = excluded.nama_file,
        status = coalesce(public.agf_kurang.status, excluded.status),
        keterangan = coalesce(public.agf_kurang.keterangan, excluded.keterangan);
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.agf_kurang_impor(text, jsonb) from public, anon;
grant execute on function public.agf_kurang_impor(text, jsonb) to authenticated;

create or replace function public.agf_kurang_bersihkan()
returns void language sql security definer set search_path to '' as $$
  delete from public.agf_kurang where tanggal < (now() at time zone 'Asia/Jakarta')::date
$$;
revoke all on function public.agf_kurang_bersihkan() from public, anon, authenticated;
-- 00.00 WIB = 17.00 UTC
select cron.schedule('bersihkan-agf-kurang', '0 17 * * *', 'select public.agf_kurang_bersihkan();');
