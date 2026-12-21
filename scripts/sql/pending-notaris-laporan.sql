-- Pending Notaris: kolom tambahan untuk laporan "Notaris Update" (template Region II)
-- Sudah diterapkan ke database (migrasi: pending_notaris_kolom_laporan, 21/12/2026).
alter table public.pending_notaris
  add column if not exists komitmen_penyelesaian text, -- kolom R
  add column if not exists penyebab_pending text,      -- kolom T
  add column if not exists keterangan_pending text;    -- kolom U

-- Perbaikan data 21/12/2026 (sekali jalan, dari file Update_Template_Pending_Notaris_Region_II_2026_bulan_November):
-- * status tiap agunan disesuaikan dengan warna kolom P (merah = pending, hitam = selesai);
--   baris berstatus Selesai di file → semua agunannya selesai.
-- * 11 uraian agunan yang tergabung dalam satu baris dipisah menjadi agunan sendiri-sendiri.
-- * tanggal covernote hasil impor lama mundur 1 hari (zona waktu) → dimajukan 1 hari (594 data).
-- * kolom R/T/U diisi dari file.
