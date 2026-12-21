-- Komitmen Debitur Downgrade to 2A: data harian, dikosongkan pukul 00.00 WIB.
-- Sudah diterapkan ke database (migrasi komitmen_dg2a); berkas ini salinan untuk arsip.
-- Tabel public.komitmen_dg2a (tanggal, unit_kode, urut, rekening, data jsonb, status UPGRADE/STAY DOWNGRADE),
-- RLS khusus Admin dan hanya tanggal hari ini, fungsi komitmen_dg2a_impor(nama_file, baris),
-- dan jadwal bersihkan-komitmen-dg2a setiap 17.00 UTC.

-- Migrasi agf_kurang_dg2a_pengawas_mks: fungsi pengawas_unit_kode_saya() dan mks_unit_kode_saya();
-- agf_kurang dibaca Admin, Pengawas unitnya, dan MKS untuk debitur miliknya (kolom OFFCR_name),
-- diubah Admin dan Pengawas; komitmen_dg2a dibaca dan diubah Admin dan Pengawas unitnya.
