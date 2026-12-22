CREATE OR REPLACE FUNCTION public.migrasi_legal_simpan(p preview_migrasi, a jsonb, p_siatomic uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid; v_kode text; v_mks uuid; v_notaris uuid; ag record;
  v_ag uuid := (select x.id from public.pk_agunan x where x.id = (a ->> 'pk_agunan_id')::uuid);
  v_teks text := a ->> 'teks'; v_st text := coalesce(a ->> 'status', 'BELUM_DI_CABANG');
  v_jenis text; v_nomor text; v_pemilik text; v_desa text; v_luas numeric;
  v_alasan text; v_migrasi text;
begin
  select id into v_id from public.daftar_migrasi_legal
   where preview_id = p.id and ((v_ag is not null and pk_agunan_id = v_ag) or (v_ag is null and pk_agunan_id is null and teks_agunan = v_teks)) limit 1;
  if v_id is null and p_siatomic is null then return; end if;

  v_alasan := case when v_st = 'PROSES_PENGIKATAN' then 'NOTARIS' when v_st in ('PERLU_ORDER', 'DALAM_PROSES_ORDER', 'SUDAH_DI_CO') then 'PENGORDERAN' end;
  v_migrasi := case when v_st = 'SIAP_MIGRASI' then 'SIAP_MIGRASI' when v_alasan = 'NOTARIS' then 'PENDING_NOTARIS'
                    when v_alasan = 'PENGORDERAN' then 'PENGORDERAN_MIGRASI_ULANG' else 'BELUM_LENGKAP' end;

  if v_ag is not null then
    select x.jenis_agunan, x.nama_pemilik, coalesce(m.nomor_sertifikat, x.nomor_sertifikat) nomor,
           coalesce(m.alamat_desa_kelurahan, x.desa_kelurahan) desa, coalesce(m.luas, x.luas_tanah) luas, ap.notaris_id
      into ag from public.pk_agunan x left join public.agunan m on m.id = x.agunan_id
      left join public.agunan_pengikatan ap on ap.pk_agunan_id = x.id where x.id = v_ag limit 1;
    v_jenis := ag.jenis_agunan; v_nomor := ag.nomor; v_pemilik := ag.nama_pemilik; v_desa := ag.desa; v_luas := ag.luas;
    select k.mks_id, coalesce(ag.notaris_id, k.notaris_id) into v_mks, v_notaris from public.pk k where k.id = p.pk_id;
  else
    -- isian manual: pakai kolom jenis, nomor, atas nama, desa, luas bila ada; selain itu dari tulisan agunan
    v_jenis := coalesce(nullif(a ->> 'jenis', ''),
                 case when v_teks ~* '^SHM[ _]NIB' then 'SHM_NIB' when v_teks ~* '^SHM' then 'SHM' else 'LAINNYA' end);
    v_nomor := coalesce(nullif(btrim(a ->> 'nomor'), ''), substring(v_teks from '(?i)\mNO\M\.?\s*(\S+)'));
    v_pemilik := coalesce(nullif(btrim(a ->> 'atas_nama'), ''), substring(v_teks from '(?i)\sAN\s+(.+)$'));
    v_desa := nullif(btrim(a ->> 'desa'), '');
    v_luas := case when replace(replace(coalesce(a ->> 'luas', ''), '.', ''), ',', '.') ~ '^\d+(\.\d+)?$'
                   then replace(replace(a ->> 'luas', '.', ''), ',', '.')::numeric end;
  end if;
  if v_jenis not in ('SHM', 'SHM_NIB') then v_jenis := 'LAINNYA'; end if;

  if v_id is null then
    select kode_unit into v_kode from public.unit where id = p.unit_id;
    insert into public.daftar_migrasi_legal (unit_id, kode_unit, nama_debitur, rekening_pinjaman, jenis_pinjaman, jenis_migrasi,
        jenis_agunan, tanggal_migrasi, preview_id, pk_id, pk_agunan_id, siatomic_id, teks_agunan, created_by)
    values (p.unit_id, v_kode, p.nama_debitur, p.rekening_kredit, p.jenis_kredit, case when p.jenis_migrasi = 'DMS' then 'DMS' else 'NON_DMS' end,
        v_jenis, (now() at time zone 'Asia/Jakarta')::date, p.id, p.pk_id, v_ag, p_siatomic, v_teks, auth.uid())
    returning id into v_id;
  end if;

  update public.daftar_migrasi_legal set
    nama_debitur = coalesce(nullif(btrim(p.nama_debitur), ''), nama_debitur),
    rekening_pinjaman = coalesce(nullif(btrim(p.rekening_kredit), ''), rekening_pinjaman),
    limit_kredit = p.limit_kredit, tenor_bulan = nullif(p.tenor, 0),
    jenis_agunan = v_jenis, jenis_agunan_lainnya = case when v_jenis = 'LAINNYA' then v_teks end,
    nomor_sertifikat = v_nomor, nama_pemilik = v_pemilik, desa = v_desa, luas_m2 = v_luas,
    tanggal_terbit = nullif(a ->> 'tanggal_terbit', '')::date,
    status_legal = case when a ->> 'pengikatan' in ('APHT', 'SKMHT') then a ->> 'pengikatan' when a ->> 'peran' = 'MORAL' then 'MORAL' end,
    alasan_belum_migrasi = v_alasan, notaris_id = v_notaris, mks_penanggung_jawab_id = v_mks,
    status_migrasi = v_migrasi, peran_agunan = a ->> 'peran', teks_agunan = v_teks,
    posisi_agunan = coalesce(a ->> 'posisi', 'CABANG'), status_agunan = v_st,
    kekurangan = public.migrasi_kekurangan(a, p.notaris),
    data_pinjaman = to_jsonb(p) - array['id', 'pk_id', 'unit_id', 'created_at', 'updated_at', 'dikirim_at', 'sumber']
  where id = v_id;
end $function$
