-- Mempercepat daftar Pending Notaris, Pending Migrasi, dan Laporan Upgrade.
-- is_active_admin() dibungkus (select ...) supaya dihitung sekali per permintaan, bukan sekali
-- per baris. Siapa yang boleh membaca dan mengubah data tidak berubah: tetap hanya admin aktif.
-- Hasil ukur Pending Notaris (597 data): 138 ms menjadi 10 ms.

begin;

alter policy pending_notaris_admin_all on public.pending_notaris
  using ((select public.is_active_admin()))
  with check ((select public.is_active_admin()));

alter policy pending_notaris_agunan_admin_all on public.pending_notaris_agunan
  using ((select public.is_active_admin()) and exists (select 1 from public.pending_notaris p where p.id = pending_notaris_agunan.pending_id))
  with check ((select public.is_active_admin()) and exists (select 1 from public.pending_notaris p where p.id = pending_notaris_agunan.pending_id));

alter policy pending_notaris_riwayat_admin_all on public.pending_notaris_riwayat
  using ((select public.is_active_admin()) and exists (select 1 from public.pending_notaris p where p.id = pending_notaris_riwayat.pending_id))
  with check ((select public.is_active_admin()) and exists (select 1 from public.pending_notaris p where p.id = pending_notaris_riwayat.pending_id));

alter policy pending_migrasi_admin_all on public.pending_migrasi
  using ((select public.is_active_admin()))
  with check ((select public.is_active_admin()));

alter policy pending_migrasi_agunan_admin_all on public.pending_migrasi_agunan
  using ((select public.is_active_admin()) and exists (select 1 from public.pending_migrasi pm where pm.id = pending_migrasi_agunan.pending_migrasi_id))
  with check ((select public.is_active_admin()) and exists (select 1 from public.pending_migrasi pm where pm.id = pending_migrasi_agunan.pending_migrasi_id));

alter policy laporan_upgrade_pilihan_admin_select on public.laporan_upgrade_pilihan
  using ((select public.is_active_admin()));

commit;
