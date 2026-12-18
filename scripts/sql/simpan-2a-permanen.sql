-- Data 2A RaportMU tersimpan sampai ditimpa file baru atau dibersihkan admin.
-- Data Easy Call tetap harian seperti sebelumnya.

-- 1. Pembersih otomatis tengah malam tidak lagi menghapus data 2A.
create or replace function public.cleanup_expired_raportmu_hasil()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_count integer;
begin
  delete from public.raportmu_hasil
  where jenis_data <> 'DUA_A'
    and tanggal_data < (now() at time zone 'Asia/Jakarta')::date;
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

-- 2. Data 2A hari sebelumnya tetap boleh dibaca. Siapa yang boleh membaca tidak berubah:
--    admin, MKS pemilik data, dan pengawasnya.
alter policy raportmu_hasil_select on public.raportmu_hasil
using (
  (jenis_data = 'DUA_A' or tanggal_data = (now() at time zone 'Asia/Jakarta')::date)
  and (
    public.is_active_admin()
    or mks_id = public.raportmu_current_mks_id()
    or exists (
      select 1 from public.mks m
      where m.id = raportmu_hasil.mks_id
        and m.pengawas_id = public.raportmu_current_pengawas_pegawai_id()
    )
  )
);

-- 3. Status Laporan Upgrade disimpan per nomor baris. Saat datanya ditimpa, status dipindah
--    mengikuti nomor rekening; status debitur yang tidak ada lagi di file baru dihapus.
create or replace function public.raportmu_hasil_pindah_status()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  lama public.laporan_upgrade_pilihan[];
begin
  select array_agg(p) into lama
  from public.laporan_upgrade_pilihan p
  where p.record_id = new.id;

  if lama is null then
    return null;
  end if;

  delete from public.laporan_upgrade_pilihan where record_id = new.id;

  insert into public.laporan_upgrade_pilihan
    (id, unit_id, tanggal_data, sumber_data, record_id, row_index, kategori, perlu_diperiksa, catatan, created_at, updated_at)
  select l.id, new.unit_id, new.tanggal_data, l.sumber_data, new.id, b.baris, l.kategori, l.perlu_diperiksa, l.catatan, l.created_at, l.updated_at
  from unnest(lama) l
  cross join lateral (
    select (e.urut - 1)::integer as baris
    from jsonb_array_elements(new.data) with ordinality e(isi, urut)
    where btrim(e.isi ->> 5) <> ''
      and btrim(e.isi ->> 5) = btrim(old.data -> l.row_index ->> 5)
    order by e.urut
    limit 1
  ) b
  on conflict (record_id, row_index) do nothing;

  return null;
end;
$$;

revoke all on function public.raportmu_hasil_pindah_status() from public, anon, authenticated;

drop trigger if exists trg_raportmu_hasil_pindah_status on public.raportmu_hasil;
create trigger trg_raportmu_hasil_pindah_status
after update of data on public.raportmu_hasil
for each row
when (old.data is distinct from new.data)
execute function public.raportmu_hasil_pindah_status();
