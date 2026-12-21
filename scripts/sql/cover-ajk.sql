-- Catatan: tabel Cover AJK (sudah dipasang di Supabase lewat migrasi "cover_ajk").
-- Data debitur KUM yang belum cover AJK dari file Region (Book KUM ... AJK).
-- Hanya Admin yang bisa membaca dan mengubah (RLS cover_ajk_admin).
create table if not exists public.cover_ajk (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.unit(id) on update cascade on delete restrict,
  acctno text not null,
  nama_debitur text, posisi date, bulan text, limit_kredit numeric(18,2), produk text,
  cifno text, nomor_aplikasi text, sc_code text, sc_desc text, nik text, status_ajk text,
  kol text, status_rekening text, rekening_agf text, saldo_agf numeric(18,2), bade numeric(18,2),
  label_posisi_saldo text, data jsonb not null default '{}'::jsonb, nama_file text,
  diunggah_oleh uuid default auth.uid(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint cover_ajk_unik unique (unit_id, acctno)
);
