-- Ceklis Data PK (sudah dijalankan di Supabase: migrasi pk_ceklis)
create table if not exists public.pk_ceklis (
  pk_id uuid primary key references public.pk(id) on delete cascade,
  kelengkapan_dok boolean not null default false,
  advis_jiwa boolean,
  advis_kebakaran boolean not null default false,
  objek_agunan text check (objek_agunan in ('BANGUNAN','KEBUN')),
  agunan boolean not null default false,
  migrasi boolean,
  migrasi_jenis text check (migrasi_jenis in ('LENGKAP','LEGAL')),
  catatan text,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.pk_ceklis enable row level security;
create policy josjis_admin_only on public.pk_ceklis for all to authenticated
  using ((select public.is_active_admin())) with check ((select public.is_active_admin()));
