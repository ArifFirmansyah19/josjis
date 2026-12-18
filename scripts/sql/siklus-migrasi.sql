-- Alur Preview Migrasi -> Siatomic (Manual/DMS) -> Migrasi Legal -> lengkap.
-- Hanya menambah kolom, fungsi, dan pemicu. Isi data lama tidak diubah:
-- data Siatomic lama otomatis terbaca sebagai Manual dan Lengkap.
begin;

/* ---------- kolom ---------- */

alter table public.preview_migrasi
  add column if not exists dimigrasi_at timestamptz,
  add column if not exists jenis_migrasi text check (jenis_migrasi in ('MANUAL', 'DMS'));

alter table public.siatomic_data
  add column if not exists jenis_migrasi text not null default 'MANUAL' check (jenis_migrasi in ('MANUAL', 'DMS')),
  add column if not exists nomor_folder text check (nomor_folder ~ '^[0-9]+$'),
  add column if not exists nomor_rak text check (nomor_rak ~ '^[0-9]+$'),
  add column if not exists kelengkapan text not null default 'LENGKAP' check (kelengkapan in ('LENGKAP', 'BELUM_LENGKAP')),
  add column if not exists tanggal_migrasi date,
  add column if not exists pk_id uuid references public.pk (id) on delete set null,
  add column if not exists preview_id uuid references public.preview_migrasi (id) on delete set null;
alter table public.siatomic_data drop constraint if exists siatomic_data_sumber_check;
alter table public.siatomic_data add constraint siatomic_data_sumber_check
  check (sumber in ('Excel SIATOMIC', 'Input Manual', 'Preview Migrasi'));
create index if not exists siatomic_data_preview_idx on public.siatomic_data (preview_id);
create index if not exists siatomic_data_pk_idx on public.siatomic_data (pk_id);

alter table public.daftar_migrasi_legal
  add column if not exists pk_id uuid references public.pk (id) on delete set null,
  add column if not exists pk_agunan_id uuid references public.pk_agunan (id) on delete cascade,
  add column if not exists preview_id uuid references public.preview_migrasi (id) on delete set null,
  add column if not exists siatomic_id uuid references public.siatomic_data (id) on delete set null,
  add column if not exists peran_agunan text check (peran_agunan in ('UTAMA', 'MORAL')),
  add column if not exists teks_agunan text,
  add column if not exists posisi_agunan text,
  add column if not exists status_agunan text,
  add column if not exists kekurangan text,
  add column if not exists data_pinjaman jsonb;
alter table public.daftar_migrasi_legal drop constraint if exists daftar_migrasi_legal_status_migrasi_check;
alter table public.daftar_migrasi_legal add constraint daftar_migrasi_legal_status_migrasi_check
  check (status_migrasi in ('BELUM_LENGKAP', 'PENDING_NOTARIS', 'PENGORDERAN_MIGRASI_ULANG', 'SIAP_MIGRASI', 'SELESAI'));
alter table public.daftar_migrasi_legal drop constraint if exists daftar_migrasi_legal_jenis_pinjaman_check;
alter table public.daftar_migrasi_legal add constraint daftar_migrasi_legal_jenis_pinjaman_check
  check (jenis_pinjaman in ('KUR', 'KUM', 'KPP', 'KSM'));
create index if not exists daftar_migrasi_legal_preview_idx on public.daftar_migrasi_legal (preview_id);
create index if not exists daftar_migrasi_legal_siatomic_idx on public.daftar_migrasi_legal (siatomic_id);
create index if not exists daftar_migrasi_legal_pk_idx on public.daftar_migrasi_legal (pk_id);
create index if not exists daftar_migrasi_legal_pk_agunan_idx on public.daftar_migrasi_legal (pk_agunan_id);

alter table public.history_order_agunan_item add column if not exists siklus jsonb;

/* ---------- nomor wajib sebelum diorder ---------- */

-- DMS: label dibentuk dari folder dan rak, jadi surat order, History, dan halaman MKS ikut menampilkannya.
create or replace function public.siatomic_nomor()
returns trigger language plpgsql set search_path to '' as $$
begin
  new.nomor_folder := nullif(btrim(new.nomor_folder), '');
  new.nomor_rak := nullif(btrim(new.nomor_rak), '');
  if new.jenis_migrasi = 'DMS' then
    new.label := case when new.nomor_folder is not null and new.nomor_rak is not null
                      then 'Folder ' || new.nomor_folder || ' / Rak ' || new.nomor_rak else '-' end;
  else
    new.label := coalesce(nullif(btrim(new.label), ''), '-');
  end if;
  if new.status = 'LOCKED' and new.label = '-' and (tg_op = 'INSERT' or old.status <> 'LOCKED' or old.label <> '-') then
    raise exception '%', case when new.jenis_migrasi = 'DMS'
      then 'Nomor folder dan rak belum diisi, jadi agunan ini belum bisa diorder.'
      else 'Nomor notasi (label) belum diisi, jadi agunan ini belum bisa diorder.' end;
  end if;
  return new;
end $$;
drop trigger if exists trg_siatomic_nomor on public.siatomic_data;
create trigger trg_siatomic_nomor
  before insert or update of label, nomor_folder, nomor_rak, jenis_migrasi, status on public.siatomic_data
  for each row execute function public.siatomic_nomor();

/* ---------- isi Preview Migrasi: tambah penghubung agunan dan nama notaris ---------- */

CREATE OR REPLACE FUNCTION public.preview_migrasi_isi(p_pk_id uuid, p_buat_baru boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  p public.pk%rowtype;
  v_mks text; v_utama text; v_moral text; v_ikat text; v_notaris text; v_cn text; v_apht text;
  v_penjamin text; v_polis text; v_detail jsonb;
begin
  select * into p from public.pk where id = p_pk_id;
  if not found then return; end if;
  if not p_buat_baru and not exists (select 1 from public.preview_migrasi where pk_id = p_pk_id) then return; end if;

  select pg.nama into v_mks from public.mks m join public.pegawai pg on pg.id = m.pegawai_id where m.id = p.mks_id;

  with ag as (
    select a.id, a.created_at, nt.nama_notaris as ikat_notaris_nama, a.jenis_agunan, a.nama_pemilik, a.status_order, a.status_dokumen,
           a.status_pengikatan, a.lokasi_keterangan,
           m.jenis_agunan_lainnya,
           ap.status as ikat_status,
           nullif(btrim(ap.nomor_apht),'') as apht_nomor, ap.tanggal_apht, ap.peringkat_apht,
           ap.covernote, ap.notaris_id as ikat_notaris,
           case when coalesce(a.peran_agunan,'UTAMA') = 'MORAL_OBLIGATION' then 'MORAL' else 'UTAMA' end as peran,
           case upper(a.jenis_agunan) when 'BPKB' then coalesce(m.nomor_bpkb, a.nomor_bpkb)
                when 'LAINNYA' then m.nomor_identitas else coalesce(m.nomor_sertifikat, a.nomor_sertifikat) end as nomor,
           coalesce(m.tanggal_terbit, a.tanggal_terbit_sertifikat) as tgl_terbit,
           coalesce(m.lokasi_fisik, a.lokasi_fisik) as lokasi
    from public.pk_agunan a
    left join public.agunan m on m.id = a.agunan_id
    left join public.agunan_pengikatan ap on ap.pk_agunan_id = a.id
    left join public.notaris nt on nt.id = coalesce(ap.notaris_id, p.notaris_id)
    where a.pk_id = p.id
  ), st as (
    select ag.*,
      public.preview_migrasi_agunan_teks(ag.jenis_agunan, ag.jenis_agunan_lainnya, ag.nomor, ag.nama_pemilik) as teks,
      case
        when ag.status_order = 'PERLU_ORDER' then 'PERLU_ORDER'
        when ag.status_order = 'DALAM_PROSES' then 'DALAM_PROSES_ORDER'
        when ag.status_dokumen = 'PROSES_PENGIKATAN_NOTARIS' and ag.apht_nomor is null and coalesce(ag.ikat_status,'') <> 'SELESAI' then 'PROSES_PENGIKATAN'
        when ag.peran = 'UTAMA' and ag.status_pengikatan = 'APHT' and ag.apht_nomor is null and coalesce(ag.ikat_status,'') <> 'SELESAI' then 'PROSES_PENGIKATAN'
        when ag.lokasi = 'CO' then 'SUDAH_DI_CO'
        when coalesce(ag.lokasi,'CABANG') <> 'CABANG' then 'BELUM_DI_CABANG'
        else 'SIAP_MIGRASI'
      end as status
    from ag
  )
  select
    jsonb_agg(jsonb_build_object(
      'pk_agunan_id', st.id,
      'peran', st.peran,
      'teks', st.teks,
      'tanggal_terbit', st.tgl_terbit,
      'posisi', coalesce(st.lokasi, 'CABANG'),
      'posisi_keterangan', st.lokasi_keterangan,
      'status', st.status,
      'notaris', case when st.status_pengikatan in ('SKMHT','APHT') then st.ikat_notaris_nama end,
      'pengikatan', case when st.status_pengikatan in ('SKMHT','APHT') then st.status_pengikatan end,
      'nomor_apht', case when st.status_pengikatan = 'APHT' then st.apht_nomor end,
      'tanggal_apht', case when st.status_pengikatan = 'APHT' then st.tanggal_apht end,
      'peringkat_apht', case when st.status_pengikatan = 'APHT' then st.peringkat_apht end
    ) order by (st.peran = 'MORAL'), st.created_at),
    string_agg(case when st.peran = 'UTAMA' then st.teks end, '; ' order by st.created_at),
    string_agg(case when st.peran = 'MORAL' then st.teks end, '; ' order by st.created_at),
    string_agg(distinct case when st.status_pengikatan in ('SKMHT','APHT') then st.status_pengikatan end, ' / '),
    string_agg(distinct case when st.status_pengikatan in ('SKMHT','APHT') then nullif(btrim(st.covernote),'') end, ' / '),
    string_agg(distinct case when st.status_pengikatan = 'APHT' then st.apht_nomor end, ' / '),
    string_agg(distinct case when st.status_pengikatan in ('SKMHT','APHT') then coalesce(st.ikat_notaris, p.notaris_id)::text end, ',')
  into v_detail, v_utama, v_moral, v_ikat, v_cn, v_apht, v_notaris
  from st;

  if v_notaris is not null then
    select string_agg(n.nama_notaris, ' / ' order by n.nama_notaris) into v_notaris
    from public.notaris n where n.id::text = any (string_to_array(v_notaris, ','));
  end if;

  if upper(coalesce(p.jenis_pengajuan_kredit, '')) = 'KUR' then
    select upper(nullif(btrim(s.provider), '')), nullif(btrim(s.nomor_polis), '')
      into v_penjamin, v_polis
    from public.pk_asuransi s where s.pk_id = p.id and s.jenis_asuransi = 'PENJAMINAN'
    order by s.updated_at desc limit 1;
  end if;

  insert into public.preview_migrasi as pm (
    pk_id, sumber, unit_id, nama_mks, nama_debitur, rekening_kredit, cif, tanggal_aplikasi, tanggal_pk,
    nomor_pk, nomor_aplikasi, jenis_kredit, limit_kredit, tenor,
    asuradur_penjaminan, nomor_polis_penjaminan, agunan_utama, agunan_moral, agunan_detail,
    jenis_pengikatan, notaris, nomor_covernote, nomor_apht, dikirim_at, updated_at
  ) values (
    p.id, 'PK', p.unit_id, v_mks, p.nama_debitur, p.rekening_kredit, p.cif, p.tanggal_aplikasi, p.tanggal_pk,
    p.nomor_pk, p.nomor_aplikasi, upper(p.jenis_pengajuan_kredit), p.limit_kredit, p.jangka_waktu,
    v_penjamin, v_polis, coalesce(v_utama, '-'), coalesce(v_moral, '-'), coalesce(v_detail, '[]'::jsonb),
    v_ikat, v_notaris, v_cn, v_apht, now(), now()
  )
  on conflict (pk_id) do update set
    unit_id = excluded.unit_id, nama_mks = excluded.nama_mks, nama_debitur = excluded.nama_debitur,
    rekening_kredit = excluded.rekening_kredit, cif = excluded.cif,
    tanggal_aplikasi = excluded.tanggal_aplikasi, tanggal_pk = excluded.tanggal_pk,
    nomor_pk = excluded.nomor_pk, nomor_aplikasi = excluded.nomor_aplikasi,
    jenis_kredit = excluded.jenis_kredit, limit_kredit = excluded.limit_kredit, tenor = excluded.tenor,
    asuradur_penjaminan = excluded.asuradur_penjaminan, nomor_polis_penjaminan = excluded.nomor_polis_penjaminan,
    agunan_utama = excluded.agunan_utama, agunan_moral = excluded.agunan_moral, agunan_detail = excluded.agunan_detail,
    jenis_pengikatan = excluded.jenis_pengikatan, notaris = excluded.notaris,
    nomor_covernote = excluded.nomor_covernote, nomor_apht = excluded.nomor_apht,
    dikirim_at = case when p_buat_baru then now() else pm.dikirim_at end,
    updated_at = now();
end;
$function$;

/* ---------- Migrasi Legal ---------- */

create or replace function public.migrasi_kekurangan(a jsonb, p_notaris text)
returns text language sql immutable set search_path to '' as $$
  select (a ->> 'teks') || case when a ->> 'peran' = 'MORAL' then ' (moral obligasi)' else ' (agunan utama)' end ||
    case a ->> 'status'
      when 'SIAP_MIGRASI' then ' sudah di cabang dan siap dimigrasi untuk melengkapi.'
      when 'PERLU_ORDER' then ' perlu diorder dulu. Setelah sampai di cabang, akan dimigrasi untuk melengkapi.'
      when 'DALAM_PROSES_ORDER' then ' masih dalam proses order. Setelah sampai di cabang, akan dimigrasi untuk melengkapi.'
      when 'PROSES_PENGIKATAN' then ' masih dalam proses pengikatan notaris' || coalesce(' ' || nullif(btrim(coalesce(a ->> 'notaris', p_notaris)), ''), '')
        || '. Menunggu pengikatan selesai, lalu dimigrasi untuk melengkapi.'
      when 'SUDAH_DI_CO' then ' masih tersimpan di CO dan perlu diorder dulu sebelum dimigrasi.'
      else ' belum di cabang (posisi: ' || case coalesce(a ->> 'posisi', '') when 'NOTARIS' then 'notaris' when 'CO' then 'CO'
        when 'LAINNYA' then coalesce(nullif(btrim(a ->> 'posisi_keterangan'), ''), 'lainnya') else lower(coalesce(a ->> 'posisi', 'belum diketahui')) end
        || '). Setelah sampai di cabang, akan dimigrasi untuk melengkapi.'
    end
$$;

-- Simpan satu agunan yang belum siap. p_siatomic null: hanya memperbarui baris yang sudah ada.
create or replace function public.migrasi_legal_simpan(p public.preview_migrasi, a jsonb, p_siatomic uuid)
returns void language plpgsql security definer set search_path to '' as $$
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
    v_jenis := case when v_teks ~* '^SHM[ _]NIB' then 'SHM_NIB' when v_teks ~* '^SHM' then 'SHM' else 'LAINNYA' end;
    v_nomor := substring(v_teks from '(?i)\mNO\M\.?\s*(\S+)');
    v_pemilik := substring(v_teks from '(?i)\sAN\s+(.+)$');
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
end $$;

-- Perubahan di Data PK (lewat Preview Migrasi) diteruskan ke Migrasi Legal.
create or replace function public.trg_preview_ke_migrasi_legal()
returns trigger language plpgsql security definer set search_path to '' as $$
declare a jsonb;
begin
  for a in select value from jsonb_array_elements(coalesce(new.agunan_detail, '[]'::jsonb)) loop
    perform public.migrasi_legal_simpan(new, a, null);
  end loop;
  return null;
end $$;
drop trigger if exists trg_preview_ke_migrasi_legal on public.preview_migrasi;
create trigger trg_preview_ke_migrasi_legal after update on public.preview_migrasi
  for each row when (new.dimigrasi_at is not null) execute function public.trg_preview_ke_migrasi_legal();

-- Baris Migrasi Legal terakhir keluar: data Siatomic-nya lengkap.
create or replace function public.trg_migrasi_legal_lengkap()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if old.siatomic_id is not null and not exists (select 1 from public.daftar_migrasi_legal where siatomic_id = old.siatomic_id) then
    update public.siatomic_data set kelengkapan = 'LENGKAP', updated_at = now() where id = old.siatomic_id;
  end if;
  return null;
end $$;
drop trigger if exists trg_migrasi_legal_lengkap on public.daftar_migrasi_legal;
create trigger trg_migrasi_legal_lengkap after delete on public.daftar_migrasi_legal
  for each row execute function public.trg_migrasi_legal_lengkap();

-- Pending Notaris ditandai selesai (atau dibatalkan): pengikatan di Data PK ikut.
create or replace function public.trg_pending_agunan_ke_pengikatan()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v text := case when new.status_pengikatan = 'SELESAI' then 'SELESAI' else 'DALAM_PROSES' end;
begin
  update public.agunan_pengikatan set status = v, updated_at = now() where pk_agunan_id = new.pk_agunan_id and status is distinct from v;
  if not exists (select 1 from public.agunan_pengikatan where pk_agunan_id = new.pk_agunan_id) then
    insert into public.agunan_pengikatan (pk_agunan_id, required_type, status) values (new.pk_agunan_id, 'APHT', v);
  end if;
  return null;
end $$;
drop trigger if exists trg_pending_agunan_ke_pengikatan on public.pending_notaris_agunan;
create trigger trg_pending_agunan_ke_pengikatan after update of status_pengikatan on public.pending_notaris_agunan
  for each row when (new.pk_agunan_id is not null and old.status_pengikatan is distinct from new.status_pengikatan)
  execute function public.trg_pending_agunan_ke_pengikatan();

/* ---------- langkah migrasi ---------- */

-- Agunan selesai dimigrasi: posisinya pindah ke CO, riwayatnya tercatat di Data PK.
create or replace function public.migrasi_agunan_ke_co(p_preview uuid, a jsonb, p_jenis text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_ag uuid := (a ->> 'pk_agunan_id')::uuid; v_hari date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if v_ag is null then
    update public.preview_migrasi set agunan_detail = (
      select jsonb_agg(case when x ->> 'teks' = a ->> 'teks' then x || '{"posisi":"CO","status":"SUDAH_DI_CO","dimigrasi":true}' else x end order by n)
      from jsonb_array_elements(agunan_detail) with ordinality e(x, n)) where id = p_preview;
    return;
  end if;
  insert into public.pk_agunan_migrasi (agunan_id, tanggal_migrasi, tanggal_selesai, status, asal, tujuan, keterangan)
  values (v_ag, v_hari, v_hari, 'SELESAI', 'Cabang', 'CO', 'Migrasi ' || case when p_jenis = 'DMS' then 'DMS' else 'manual' end);
  update public.agunan set lokasi_fisik = 'CO', updated_at = now() where id = (select agunan_id from public.pk_agunan where id = v_ag);
  update public.pk_agunan set lokasi_fisik = 'CO', status_migrasi = 'SUDAH_MIGRASI', status_order = 'TIDAK_PERLU_ORDER', updated_at = now() where id = v_ag;
end $$;

create or replace function public.proses_migrasi(p_ids uuid[], p_jenis text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  p public.preview_migrasi%rowtype; v_id uuid; v_sid uuid; a jsonb; v_kode text; v_ada text;
  v_utama text; v_moral text; v_sisa int; v_sebab text;
  n_lengkap int := 0; n_kurang int := 0; n_legal int := 0; v_lewat jsonb := '[]'::jsonb;
begin
  if not public.is_active_admin() then raise exception 'Hanya Admin yang dapat memproses migrasi.' using errcode = '42501'; end if;
  if p_jenis is null or p_jenis not in ('MANUAL', 'DMS') then raise exception 'Pilih jenis migrasi: Manual atau DMS.'; end if;
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception 'Belum ada data yang dipilih.'; end if;

  foreach v_id in array p_ids loop
    select * into p from public.preview_migrasi where id = v_id for update;
    if not found then continue; end if;
    if p.pk_id is not null and p.dimigrasi_at is null then
      perform public.preview_migrasi_isi(p.pk_id, false);   -- pakai keadaan Data PK terbaru
      select * into p from public.preview_migrasi where id = v_id;
    end if;

    select kode_unit into v_kode from public.unit where id = p.unit_id;
    select case when jenis_migrasi = 'DMS' then 'DMS' else 'Manual' end into v_ada from public.siatomic_data
     where unit_id = p.unit_id and regexp_replace(rekening_pinjaman, '\D', '', 'g') = regexp_replace(p.rekening_kredit, '\D', '', 'g') limit 1;
    v_sebab := case
      when p.dimigrasi_at is not null then 'sudah dimigrasi sebelumnya'
      when nullif(btrim(p.nama_debitur), '') is null then 'nama debitur kosong'
      when nullif(regexp_replace(coalesce(p.rekening_kredit, ''), '\D', '', 'g'), '') is null then 'nomor rekening pinjaman belum diisi'
      when v_kode is null or v_kode not in ('JKK1', 'JKK2') then 'unit tidak dikenal'
      when v_ada is not null then 'rekening sudah ada di Siatomic ' || v_ada
      when p.jenis_kredit is null or p.jenis_kredit not in ('KUR', 'KUM', 'KPP', 'KSM') then 'jenis kredit belum diisi'
    end;
    if v_sebab is not null then
      v_lewat := v_lewat || jsonb_build_object('id', v_id, 'nama', p.nama_debitur, 'alasan', v_sebab);
      continue;
    end if;

    select string_agg(x ->> 'teks', E'\n' order by n) filter (where x ->> 'status' = 'SIAP_MIGRASI' and x ->> 'peran' = 'UTAMA'),
           string_agg(x ->> 'teks', E'\n' order by n) filter (where x ->> 'status' = 'SIAP_MIGRASI' and x ->> 'peran' = 'MORAL'),
           count(*) filter (where x ->> 'status' is distinct from 'SIAP_MIGRASI')
      into v_utama, v_moral, v_sisa
      from jsonb_array_elements(coalesce(p.agunan_detail, '[]'::jsonb)) with ordinality e(x, n);

    insert into public.siatomic_data (unit_id, sumber, debitur, rekening_pinjaman, label, status_dokumen, agunan_utama, moral_obligation,
        mbu, status, jenis_migrasi, kelengkapan, tanggal_migrasi, pk_id, preview_id)
    values (p.unit_id, 'Preview Migrasi', upper(btrim(p.nama_debitur)), btrim(p.rekening_kredit), '-', 'TERSEDIA',
        coalesce(v_utama, 'PK DAN DOKUMEN LEGAL LAINNYA'), coalesce(v_moral, '-'),
        case v_kode when 'JKK1' then 'KCP MMU Kuamang Kuning 1' else 'MBU Kuamang Kuning 2' end, 'AVAILABLE', p_jenis,
        case when v_sisa > 0 then 'BELUM_LENGKAP' else 'LENGKAP' end, (now() at time zone 'Asia/Jakarta')::date, p.pk_id, p.id)
    returning id into v_sid;

    update public.preview_migrasi set dimigrasi_at = now(), jenis_migrasi = p_jenis where id = p.id returning * into p;

    for a in select value from jsonb_array_elements(coalesce(p.agunan_detail, '[]'::jsonb)) loop
      if a ->> 'status' = 'SIAP_MIGRASI' then
        perform public.migrasi_agunan_ke_co(p.id, a, p_jenis);
      else
        perform public.migrasi_legal_simpan(p, a, v_sid);
        n_legal := n_legal + 1;
      end if;
    end loop;
    if v_sisa > 0 then n_kurang := n_kurang + 1; else n_lengkap := n_lengkap + 1; end if;
  end loop;

  return jsonb_build_object('lengkap', n_lengkap, 'belum_lengkap', n_kurang, 'legal', n_legal, 'dilewati', v_lewat);
end $$;

-- Admin mengubah posisi dan status agunan di Migrasi Legal; Data PK dan Pending Notaris ikut.
create or replace function public.ubah_agunan_migrasi_legal(p_id uuid, p_posisi text, p_status text, p_catatan text default null)
returns text language plpgsql security definer set search_path to '' as $$
declare l public.daftar_migrasi_legal%rowtype; v_hasil text;
begin
  if not public.is_active_admin() then raise exception 'Hanya Admin yang dapat mengubah status agunan.' using errcode = '42501'; end if;
  select * into l from public.daftar_migrasi_legal where id = p_id for update;
  if not found or l.preview_id is null then raise exception 'Data ini tidak terhubung ke Preview Migrasi.'; end if;
  if p_posisi is null or p_posisi not in ('CABANG', 'NOTARIS', 'CO', 'LAINNYA') then raise exception 'Pilih posisi agunan.'; end if;
  if p_status is null or p_status not in ('SIAP_MIGRASI', 'PERLU_ORDER', 'DALAM_PROSES_ORDER', 'PROSES_PENGIKATAN', 'BELUM_DI_CABANG') then
    raise exception 'Pilih status agunan.';
  end if;
  if p_status = 'SIAP_MIGRASI' and p_posisi <> 'CABANG' then raise exception 'Agunan baru siap dimigrasi kalau posisinya sudah di cabang.'; end if;
  if p_status = 'BELUM_DI_CABANG' and p_posisi = 'CABANG' then raise exception 'Posisi sudah di cabang. Pilih status yang lain.'; end if;

  if l.pk_agunan_id is not null then
    update public.agunan set lokasi_fisik = p_posisi, updated_at = now()
     where id = (select agunan_id from public.pk_agunan where id = l.pk_agunan_id) and lokasi_fisik is distinct from p_posisi;
    if l.status_legal = 'APHT' and p_status in ('SIAP_MIGRASI', 'PROSES_PENGIKATAN') then
      update public.pending_notaris_agunan set status_pengikatan = case when p_status = 'SIAP_MIGRASI' then 'SELESAI' else 'PENDING' end
       where pk_agunan_id = l.pk_agunan_id;
      update public.agunan_pengikatan set status = case when p_status = 'SIAP_MIGRASI' then 'SELESAI' else 'DALAM_PROSES' end, updated_at = now()
       where pk_agunan_id = l.pk_agunan_id;
      if not found then
        insert into public.agunan_pengikatan (pk_agunan_id, required_type, status)
        values (l.pk_agunan_id, 'APHT', case when p_status = 'SIAP_MIGRASI' then 'SELESAI' else 'DALAM_PROSES' end);
      end if;
    end if;
    update public.pk_agunan set lokasi_fisik = p_posisi,
      status_order = case p_status when 'PERLU_ORDER' then 'PERLU_ORDER' when 'DALAM_PROSES_ORDER' then 'DALAM_PROSES' else 'TIDAK_PERLU_ORDER' end,
      status_dokumen = case p_status when 'SIAP_MIGRASI' then 'SIAP_MIGRASI' when 'PROSES_PENGIKATAN' then 'PROSES_PENGIKATAN_NOTARIS' else 'BELUM_BISA_DIMIGRASI' end,
      updated_at = now()
    where id = l.pk_agunan_id;
  else
    update public.preview_migrasi set agunan_detail = (
      select jsonb_agg(case when x ->> 'teks' = l.teks_agunan then x || jsonb_build_object('posisi', p_posisi, 'status', p_status) else x end order by n)
      from jsonb_array_elements(agunan_detail) with ordinality e(x, n)) where id = l.preview_id;
  end if;

  update public.daftar_migrasi_legal set catatan = nullif(btrim(p_catatan), ''), updated_by = auth.uid() where id = p_id returning status_agunan into v_hasil;
  return v_hasil;
end $$;

-- Agunan susulan: jenis migrasinya mengikuti data Siatomic yang sudah ada.
create or replace function public.migrasikan_agunan_legal(p_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare l public.daftar_migrasi_legal%rowtype; s public.siatomic_data%rowtype; a jsonb;
begin
  if not public.is_active_admin() then raise exception 'Hanya Admin yang dapat memproses migrasi.' using errcode = '42501'; end if;
  select * into l from public.daftar_migrasi_legal where id = p_id for update;
  if not found then raise exception 'Data sudah tidak ada di Migrasi Legal. Muat ulang halaman.'; end if;
  if l.preview_id is null then raise exception 'Data ini tidak terhubung ke Preview Migrasi.'; end if;
  if l.status_agunan is distinct from 'SIAP_MIGRASI' or l.posisi_agunan is distinct from 'CABANG' then
    raise exception 'Agunan ini belum siap. Ubah dulu posisinya menjadi di cabang dan statusnya siap migrasi.';
  end if;
  select * into s from public.siatomic_data where id = l.siatomic_id or (l.siatomic_id is null and preview_id = l.preview_id) limit 1 for update;
  if not found then raise exception 'Data pinjaman ini tidak ada di Siatomic. Kemungkinan sudah diorder, periksa di History Order Agunan.'; end if;

  select x into a from public.preview_migrasi pm, jsonb_array_elements(pm.agunan_detail) x where pm.id = l.preview_id
    and case when l.pk_agunan_id is not null then x ->> 'pk_agunan_id' = l.pk_agunan_id::text else x ->> 'teks' = l.teks_agunan end limit 1;
  if a is null then raise exception 'Agunan ini sudah tidak ada di Data PK.'; end if;

  if l.peran_agunan = 'MORAL' then
    update public.siatomic_data set updated_at = now(),
      moral_obligation = case when coalesce(btrim(moral_obligation), '') in ('', '-') then l.teks_agunan else moral_obligation || E'\n' || l.teks_agunan end where id = s.id;
  else
    update public.siatomic_data set updated_at = now(),
      agunan_utama = case when coalesce(btrim(agunan_utama), '') in ('', '-', 'PK DAN DOKUMEN LEGAL LAINNYA') then l.teks_agunan else agunan_utama || E'\n' || l.teks_agunan end where id = s.id;
  end if;
  update public.daftar_migrasi_legal set siatomic_id = s.id where id = l.id;
  delete from public.daftar_migrasi_legal where id = l.id;
  perform public.migrasi_agunan_ke_co(l.preview_id, a, s.jenis_migrasi);

  return (select jsonb_build_object('jenis', jenis_migrasi, 'kelengkapan', kelengkapan,
    'sisa', (select count(*) from public.daftar_migrasi_legal where siatomic_id = s.id)) from public.siatomic_data where id = s.id);
end $$;

-- Salah pilih jenis atau salah data: kembalikan ke Preview, selama belum dikunci untuk order.
create or replace function public.batalkan_migrasi(p_preview uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare p public.preview_migrasi%rowtype; s public.siatomic_data%rowtype; v_ag uuid[];
begin
  if not public.is_active_admin() then raise exception 'Hanya Admin yang dapat membatalkan migrasi.' using errcode = '42501'; end if;
  select * into p from public.preview_migrasi where id = p_preview for update;
  if not found or p.dimigrasi_at is null then raise exception 'Data ini belum dimigrasi.'; end if;
  select * into s from public.siatomic_data where preview_id = p.id for update;
  if not found then raise exception 'Data sudah tidak ada di Siatomic, jadi migrasinya tidak bisa dibatalkan.'; end if;
  if s.status = 'LOCKED' then raise exception 'Data sedang dikunci untuk order oleh %. Batalkan ordernya dulu.', coalesce(s.locked_by_name, 'pengguna lain'); end if;

  select array_agg(id) into v_ag from public.pk_agunan where pk_id = p.pk_id and status_migrasi = 'SUDAH_MIGRASI';
  delete from public.daftar_migrasi_legal where preview_id = p.id;
  delete from public.siatomic_data where id = s.id;
  update public.preview_migrasi set dimigrasi_at = null, jenis_migrasi = null, agunan_detail = case when pk_id is not null then agunan_detail else (
      select jsonb_agg(case when x ? 'dimigrasi' then (x - 'dimigrasi') || '{"posisi":"CABANG","status":"SIAP_MIGRASI"}' else x end order by n)
      from jsonb_array_elements(agunan_detail) with ordinality e(x, n)) end where id = p.id;
  if v_ag is not null then
    delete from public.pk_agunan_migrasi where agunan_id = any (v_ag) and tanggal_migrasi >= s.tanggal_migrasi and keterangan in ('Migrasi DMS', 'Migrasi manual');
    update public.agunan set lokasi_fisik = 'CABANG', updated_at = now() where id in (select agunan_id from public.pk_agunan where id = any (v_ag));
    update public.pk_agunan set lokasi_fisik = 'CABANG', status_migrasi = 'BELUM_MIGRASI', updated_at = now() where id = any (v_ag);
  end if;
end $$;

/* ---------- History Order ikut membawa folder, rak, dan kelengkapan ---------- */

CREATE OR REPLACE FUNCTION public.pindahkan_ke_history(p_unit_id uuid, p_folder_id uuid, p_items jsonb, p_pdf_path text DEFAULT NULL::text, p_pdf_name text DEFAULT NULL::text, p_pdf_size bigint DEFAULT NULL::bigint, p_user_name text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.siatomic_data%rowtype;
  v_item jsonb;
  v_count int := 0;
  v_is_admin boolean := public.is_active_admin();
begin
  if not v_is_admin then raise exception 'Hanya Admin yang dapat membuat surat dan memindahkan data ke History.' using errcode = '42501'; end if; if not public.history_order_can_write(p_unit_id) then
    raise exception 'Anda tidak memiliki akses untuk unit ini.';
  end if;

  if not exists (select 1 from public.history_order_agunan_folder f where f.id = p_folder_id and f.unit_id = p_unit_id) then
    raise exception 'Folder history tidak valid.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Tidak ada data yang dipindahkan.';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    select * into r from public.siatomic_data
     where id = (v_item->>'id')::uuid and unit_id = p_unit_id
     for update;

    if not found then
      raise exception 'Data tidak ditemukan atau sudah dipindahkan sebelumnya.';
    end if;
    if r.status <> 'LOCKED' then
      raise exception 'Data % belum berstatus terkunci.', r.debitur;
    end if;
    if not v_is_admin and r.locked_by_user_id is distinct from auth.uid() then
      raise exception 'Data % dikunci oleh %. Hanya pemilik kunci atau Admin yang dapat memindahkan.', r.debitur, coalesce(r.locked_by_name, 'pengguna lain');
    end if;

    insert into public.history_order_agunan_item (
      folder_id, unit_id, source_id, debitur, rekening_pinjaman, label, agunan_utama,
      agunan_surat, keterangan, status_dokumen, moral_obligation, mbu, sumber,
      locked_by_name, locked_at, tanggal_order, moved_by_name, siklus
    ) values (
      p_folder_id, p_unit_id, r.id, r.debitur, r.rekening_pinjaman, r.label, r.agunan_utama,
      nullif(btrim(v_item->>'agunan_surat'), ''), nullif(btrim(v_item->>'keterangan'), ''),
      r.status_dokumen, r.moral_obligation, r.mbu, r.sumber,
      r.locked_by_name, r.locked_at, now(), p_user_name,
      jsonb_strip_nulls(jsonb_build_object('jenis_migrasi', r.jenis_migrasi, 'nomor_folder', r.nomor_folder, 'nomor_rak', r.nomor_rak,
        'kelengkapan', r.kelengkapan, 'tanggal_migrasi', r.tanggal_migrasi, 'pk_id', r.pk_id, 'preview_id', r.preview_id))
    );

    delete from public.siatomic_data where id = r.id;
    v_count := v_count + 1;
  end loop;

  if p_pdf_path is not null then
    if p_pdf_path not like (p_unit_id::text || '/' || p_folder_id::text || '/%') then
      raise exception 'Lokasi file PDF tidak valid.';
    end if;
    insert into public.history_order_agunan_file (folder_id, unit_id, file_name, storage_path, size_bytes, uploaded_by_name)
    values (p_folder_id, p_unit_id, coalesce(p_pdf_name, 'order-agunan.pdf'), p_pdf_path, p_pdf_size, p_user_name);
  end if;

  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.rollback_history_item(p_item_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.history_order_agunan_item%rowtype;
  v_id uuid;
begin
  select * into r from public.history_order_agunan_item where id = p_item_id for update;
  if not found then
    raise exception 'Data history tidak ditemukan.';
  end if;
  if not public.history_order_can_write(r.unit_id) then
    raise exception 'Anda tidak memiliki akses untuk unit ini.';
  end if;

  begin
    insert into public.siatomic_data (
      unit_id, sumber, debitur, rekening_pinjaman, label, status_dokumen,
      agunan_utama, moral_obligation, mbu, status,
      jenis_migrasi, nomor_folder, nomor_rak, kelengkapan, tanggal_migrasi, pk_id, preview_id
    ) values (
      r.unit_id, coalesce(r.sumber, 'Input Manual'), r.debitur, r.rekening_pinjaman, r.label,
      r.status_dokumen, r.agunan_utama, r.moral_obligation, r.mbu, 'AVAILABLE',
      coalesce(r.siklus ->> 'jenis_migrasi', 'MANUAL'), r.siklus ->> 'nomor_folder', r.siklus ->> 'nomor_rak',
      coalesce(r.siklus ->> 'kelengkapan', 'LENGKAP'), (r.siklus ->> 'tanggal_migrasi')::date,
      (select id from public.pk where id = (r.siklus ->> 'pk_id')::uuid),
      (select id from public.preview_migrasi where id = (r.siklus ->> 'preview_id')::uuid)
    ) returning id into v_id;
  exception when unique_violation then
    raise exception 'Data dengan debitur dan rekening yang sama sudah ada di SIATOMIC.';
  end;

  -- agunan yang masih menunggu di Migrasi Legal disambungkan lagi ke baris ini
  update public.daftar_migrasi_legal set siatomic_id = v_id
   where siatomic_id is null and preview_id = (r.siklus ->> 'preview_id')::uuid;

  delete from public.history_order_agunan_item where id = r.id;
  return v_id;
end;
$function$;

/* ---------- hak akses ---------- */

revoke execute on function public.siatomic_nomor(), public.migrasi_kekurangan(jsonb, text),
  public.migrasi_legal_simpan(public.preview_migrasi, jsonb, uuid), public.trg_preview_ke_migrasi_legal(), public.trg_migrasi_legal_lengkap(),
  public.trg_pending_agunan_ke_pengikatan(), public.migrasi_agunan_ke_co(uuid, jsonb, text), public.proses_migrasi(uuid[], text),
  public.ubah_agunan_migrasi_legal(uuid, text, text, text), public.migrasikan_agunan_legal(uuid), public.batalkan_migrasi(uuid)
  from public, anon, authenticated;
grant execute on function public.proses_migrasi(uuid[], text), public.ubah_agunan_migrasi_legal(uuid, text, text, text),
  public.migrasikan_agunan_legal(uuid), public.batalkan_migrasi(uuid) to authenticated;
-- dipanggil pemicu saat siapa pun menyimpan siatomic_data
grant execute on function public.siatomic_nomor() to authenticated;

commit;

-- PK baru tidak lagi otomatis masuk Preview Migrasi; Admin yang mengirim lewat kirim_pk_ke_preview_migrasi.
-- PK yang sudah dikirim tetap diperbarui kalau datanya berubah.
create or replace function public.trg_pk_preview_migrasi()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.preview_migrasi_isi(new.id, false);
  return new;
end $$;
