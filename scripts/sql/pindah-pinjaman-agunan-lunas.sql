-- Agunan lunas yang dipakai lagi di pinjaman lain ("Pindahkan ke Pinjaman Lain").
-- Draft memakai tabel draft_penyerahan_agunan_lunas dengan payload.jenis = 'PINDAH_PINJAMAN'.
-- Hasilnya masuk serah_terima_agunan_lunas tanpa nomor BAST dan tanpa nomor surat keluar.

alter table public.serah_terima_agunan_lunas
  alter column tahun_surat drop not null,
  alter column nomor_urut_surat drop not null;

-- Penyerahan biasa tetap wajib bernomor; hanya pindah pinjaman yang boleh kosong.
alter table public.serah_terima_agunan_lunas
  add constraint serah_terima_nomor_surat_wajib check (
    (tahun_surat is not null and nomor_urut_surat is not null)
    or coalesce(data_lengkap ->> 'jenis', '') = 'PINDAH_PINJAMAN'
  );

create or replace function public.proses_pindah_pinjaman_agunan_lunas(
  p_draft_id uuid,
  p_dokumen_path text,
  p_nama_file_asli text default null,
  p_ukuran_file_bytes bigint default null,
  p_jumlah_foto integer default null
) returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  d public.draft_penyerahan_agunan_lunas%rowtype;
  v_id uuid;
  v_hapus integer := 0;
begin
  if not public.is_active_admin() then
    raise exception 'Akses ditolak: hanya Admin aktif yang dapat memindahkan agunan.' using errcode = '42501';
  end if;
  if nullif(trim(p_dokumen_path), '') is null then
    raise exception 'Foto bukti wajib diunggah.';
  end if;

  select * into d from public.draft_penyerahan_agunan_lunas where id = p_draft_id for update;
  if not found then
    raise exception 'Draft tidak ditemukan atau sudah diproses.' using errcode = 'P0002';
  end if;
  if coalesce(d.payload ->> 'jenis', '') <> 'PINDAH_PINJAMAN' then
    raise exception 'Draft ini adalah draft BAST penyerahan, bukan pindah pinjaman.';
  end if;
  if d.agunan_lunas_id is null then
    raise exception 'Data Agunan Lunas untuk draft ini sudah tidak ada. Hapus draft ini.';
  end if;

  insert into public.serah_terima_agunan_lunas (
    unit_id, nama_debitur, nomor_rekening_pinjaman, tanggal_penyerahan,
    dokumen_path, nama_file_asli, tipe_file_asli, ukuran_file_bytes,
    agunan_lunas_id, nomor_pk, jumlah_foto, data_lengkap
  ) values (
    d.unit_id, trim(d.nama_debitur), coalesce(nullif(trim(d.nomor_rekening_pinjaman), ''), '-'),
    (now() at time zone 'Asia/Jakarta')::date,
    p_dokumen_path, p_nama_file_asli, 'application/pdf', p_ukuran_file_bytes,
    d.agunan_lunas_id, d.nomor_pk, p_jumlah_foto, d.payload
  ) returning id into v_id;

  delete from public.draft_penyerahan_agunan_lunas where id = d.id;

  -- pihak lain, pengambil, dan detail ikut terhapus lewat cascade
  delete from public.agunan_lunas_data where id = d.agunan_lunas_id;
  get diagnostics v_hapus = row_count;

  return jsonb_build_object('id', v_id, 'agunan_lunas_dihapus', v_hapus > 0);
end;
$function$;

revoke all on function public.proses_pindah_pinjaman_agunan_lunas(uuid, text, text, bigint, integer) from public, anon;
grant execute on function public.proses_pindah_pinjaman_agunan_lunas(uuid, text, text, bigint, integer) to authenticated, service_role;
