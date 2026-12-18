-- Menghapus data buka blokir yang SUDAH ditutup, setiap pukul 00.00 WIB (17.00 UTC).
-- Yang belum ditutup tidak pernah terhapus.
create or replace function public.hapus_blokir_ditutup()
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  jumlah integer;
begin
  delete from public.request_buka_blokir
  where status_pengembalian = 'DONE'
    and (status_pengembalian_at at time zone 'Asia/Jakarta')::date
        < (now() at time zone 'Asia/Jakarta')::date;
  get diagnostics jumlah = row_count;
  return jumlah;
end;
$$;

revoke all on function public.hapus_blokir_ditutup() from public, anon, authenticated;

select cron.schedule('hapus-blokir-ditutup', '0 17 * * *', 'select public.hapus_blokir_ditutup();');
