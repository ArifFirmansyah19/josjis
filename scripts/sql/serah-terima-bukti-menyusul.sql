-- Serah terima agunan lunas: proses draft dengan bukti menyusul (PDF bukti diunggah belakangan)

alter table public.serah_terima_agunan_lunas alter column dokumen_path drop not null;

drop function if exists public.proses_draft_penyerahan_agunan_lunas(uuid, text, text, bigint, integer, date, text);
drop function if exists public.proses_pindah_pinjaman_agunan_lunas(uuid, text, text, bigint, integer);

create function public.proses_draft_penyerahan_agunan_lunas(
  p_draft_id uuid,
  p_dokumen_path text,
  p_nama_file_asli text default null,
  p_ukuran_file_bytes bigint default null,
  p_jumlah_foto integer default null,
  p_tanggal_penyerahan date default null,
  p_nomor_rekening_pinjaman text default null,
  p_bukti_menyusul boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  d public.draft_penyerahan_agunan_lunas%rowtype;
  v_tgl date;
  v_tahun integer;
  v_nomor integer;
  v_rek text;
  v_hari text;
  v_id uuid;
  v_sk uuid;
  v_hapus integer := 0;
  v_path text := nullif(trim(p_dokumen_path), '');
begin
  if not public.is_active_admin() then
    raise exception 'Akses ditolak: hanya Admin aktif yang dapat memproses penyerahan.' using errcode = '42501';
  end if;
  if v_path is null and not coalesce(p_bukti_menyusul, false) then
    raise exception 'Bukti penyerahan wajib diunggah.';
  end if;

  select * into d from public.draft_penyerahan_agunan_lunas where id = p_draft_id for update;
  if not found then
    raise exception 'Draft tidak ditemukan atau sudah diproses.' using errcode = 'P0002';
  end if;

  v_tgl := coalesce(p_tanggal_penyerahan, d.tanggal_bast);
  v_rek := coalesce(nullif(trim(p_nomor_rekening_pinjaman), ''), nullif(trim(d.nomor_rekening_pinjaman), ''));
  if v_rek is null then
    raise exception 'Nomor rekening pinjaman wajib diisi.';
  end if;

  if d.nomor_bast_mode = 'TEMPLATE' and d.nomor_urut_surat is not null and d.tahun_surat is not null then
    v_nomor := d.nomor_urut_surat;
    v_tahun := d.tahun_surat;
    if exists (
      select 1 from public.surat_keluar s
      where s.unit_id = d.unit_id and s.tahun = v_tahun and s.nomor_urut = v_nomor
    ) then
      raise exception 'Nomor surat % tahun % sudah dipakai. Buka draft di halaman BAST, ganti nomor urut, lalu simpan ulang.', v_nomor, v_tahun
        using errcode = '23505';
    end if;
    insert into public.surat_keluar_counter (unit_id, tahun, nomor_awal, nomor_terakhir)
    values (d.unit_id, v_tahun, 1, 0)
    on conflict (unit_id, tahun) do nothing;
    update public.surat_keluar_counter
       set nomor_terakhir = greatest(nomor_terakhir, v_nomor), updated_at = now()
     where unit_id = d.unit_id and tahun = v_tahun;
  else
    v_tahun := extract(year from v_tgl)::integer;
    v_nomor := public.get_next_surat_keluar_number(d.unit_id, v_tahun);
  end if;

  v_hari := case extract(dow from v_tgl)::integer
    when 0 then 'Minggu' when 1 then 'Senin' when 2 then 'Selasa' when 3 then 'Rabu'
    when 4 then 'Kamis' when 5 then 'Jumat' when 6 then 'Sabtu' end;

  insert into public.serah_terima_agunan_lunas (
    unit_id, nama_debitur, nomor_rekening_pinjaman, tanggal_penyerahan,
    tahun_surat, nomor_urut_surat, dokumen_path, nama_file_asli, tipe_file_asli,
    ukuran_file_bytes, agunan_lunas_id, nomor_bast, nomor_pk, jumlah_foto, data_lengkap
  ) values (
    d.unit_id, trim(d.nama_debitur), v_rek, v_tgl,
    v_tahun, v_nomor, v_path, case when v_path is null then null else p_nama_file_asli end,
    case when v_path is null then null else 'application/pdf' end,
    case when v_path is null then null else p_ukuran_file_bytes end,
    d.agunan_lunas_id, d.nomor_bast, d.nomor_pk,
    case when v_path is null then null else p_jumlah_foto end, d.payload
  ) returning id into v_id;

  insert into public.surat_keluar (
    unit_id, tahun, nomor_urut, tanggal, hari, keterangan, tujuan, sumber, sumber_id
  ) values (
    d.unit_id, v_tahun, v_nomor, v_tgl, v_hari,
    'BAST PENYERAHAN AGUNAN LUNAS (' || upper(trim(d.nama_debitur)) || ')',
    'YBS', 'SERAH_TERIMA_AGUNAN_LUNAS', v_id
  ) returning id into v_sk;

  update public.serah_terima_agunan_lunas
     set surat_keluar_id = v_sk, updated_at = now()
   where id = v_id;

  delete from public.draft_penyerahan_agunan_lunas where id = d.id;

  -- Data debitur di Agunan Lunas ikut dihapus (pihak lain, pengambil, dan detail terhapus lewat cascade)
  if d.agunan_lunas_id is not null then
    delete from public.agunan_lunas_data where id = d.agunan_lunas_id;
    get diagnostics v_hapus = row_count;
  end if;

  return jsonb_build_object('id', v_id, 'tahun_surat', v_tahun, 'nomor_urut_surat', v_nomor,
                            'surat_keluar_id', v_sk, 'agunan_lunas_dihapus', v_hapus > 0,
                            'bukti_menyusul', v_path is null);
end;
$function$;

create function public.proses_pindah_pinjaman_agunan_lunas(
  p_draft_id uuid,
  p_dokumen_path text,
  p_nama_file_asli text default null,
  p_ukuran_file_bytes bigint default null,
  p_jumlah_foto integer default null,
  p_bukti_menyusul boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  d public.draft_penyerahan_agunan_lunas%rowtype;
  v_id uuid;
  v_hapus integer := 0;
  v_path text := nullif(trim(p_dokumen_path), '');
begin
  if not public.is_active_admin() then
    raise exception 'Akses ditolak: hanya Admin aktif yang dapat memindahkan agunan.' using errcode = '42501';
  end if;
  if v_path is null and not coalesce(p_bukti_menyusul, false) then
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
    v_path, case when v_path is null then null else p_nama_file_asli end,
    case when v_path is null then null else 'application/pdf' end,
    case when v_path is null then null else p_ukuran_file_bytes end,
    d.agunan_lunas_id, d.nomor_pk, case when v_path is null then null else p_jumlah_foto end, d.payload
  ) returning id into v_id;

  delete from public.draft_penyerahan_agunan_lunas where id = d.id;

  -- pihak lain, pengambil, dan detail ikut terhapus lewat cascade
  delete from public.agunan_lunas_data where id = d.agunan_lunas_id;
  get diagnostics v_hapus = row_count;

  return jsonb_build_object('id', v_id, 'agunan_lunas_dihapus', v_hapus > 0, 'bukti_menyusul', v_path is null);
end;
$function$;

revoke all on function public.proses_draft_penyerahan_agunan_lunas(uuid, text, text, bigint, integer, date, text, boolean) from public, anon;
revoke all on function public.proses_pindah_pinjaman_agunan_lunas(uuid, text, text, bigint, integer, boolean) from public, anon;
grant execute on function public.proses_draft_penyerahan_agunan_lunas(uuid, text, text, bigint, integer, date, text, boolean) to authenticated, service_role;
grant execute on function public.proses_pindah_pinjaman_agunan_lunas(uuid, text, text, bigint, integer, boolean) to authenticated, service_role;
