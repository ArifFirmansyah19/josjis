-- Data PK adalah data akar: menghapusnya ikut menghapus semua proses yang terhubung.
-- cek_hapus_pk   : daftar proses yang masih memakai PK ini, ditampilkan sebelum menghapus.
-- hapus_pk_semua : menghapus PK beserta semua proses itu dalam satu transaksi.
-- Fungsi lama hapus_pk tidak diubah, supaya versi aplikasi yang belum diperbarui tidak
-- menghapus proses lain tanpa menampilkan daftarnya.

create or replace function public.cek_hapus_pk(p_pk_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
  p public.pk%rowtype; v_ag uuid[]; v_prev uuid[]; v_sia uuid[]; v_rek text; v_ikut jsonb; v_tetap jsonb;
begin
  if not public.is_active_admin() then
    raise exception 'Akses ditolak: hanya Admin aktif yang dapat menghapus PK.' using errcode = '42501';
  end if;
  select * into p from public.pk where id = p_pk_id;
  if not found then raise exception 'PK tidak ditemukan.' using errcode = 'P0002'; end if;
  select coalesce(array_agg(id), '{}') into v_ag from public.pk_agunan where pk_id = p.id;
  select coalesce(array_agg(id), '{}') into v_prev from public.preview_migrasi where pk_id = p.id;
  select coalesce(array_agg(id), '{}') into v_sia from public.siatomic_data where pk_id = p.id or preview_id = any (v_prev);
  v_rek := nullif(regexp_replace(coalesce(p.rekening_kredit, ''), '\D', '', 'g'), '');

  -- jalan: prosesnya belum selesai
  with d (urut, kunci, jalan, teks) as (
    select 1, 'PELUNASAN', false, concat_ws(', ', initcap(replace(x.jenis_paid_off, '_', ' ')), to_char(x.tanggal_paid_off, 'DD/MM/YYYY'), 'bukti ' || nullif(x.nama_file_asli, ''))
      from public.pk_pelunasan x where x.pk_id = p.id
    union all
    select 2, 'PREVIEW', x.dimigrasi_at is null,
      case when x.dimigrasi_at is null then 'Belum dimigrasi' else 'Sudah dimigrasi ' || to_char(x.dimigrasi_at at time zone 'Asia/Jakarta', 'DD/MM/YYYY') end
      from public.preview_migrasi x where x.pk_id = p.id
    union all
    select 3, case when x.jenis_migrasi = 'DMS' then 'SIATOMIC_DMS' else 'SIATOMIC_MANUAL' end,
      x.kelengkapan <> 'LENGKAP' or x.status = 'LOCKED' or exists (select 1 from public.siatomic_order o where o.siatomic_id = x.id),
      concat_ws(', ', nullif(x.label, ''), case when x.kelengkapan = 'LENGKAP' then 'lengkap' else 'belum lengkap' end,
        case when x.status = 'LOCKED' then 'sedang dikunci' || coalesce(' oleh ' || x.locked_by_name, '') end,
        case when exists (select 1 from public.siatomic_order o where o.siatomic_id = x.id) then 'ada order' end,
        (select count(*) || ' foto bukti' from public.siatomic_order_bukti b where b.siatomic_id = x.id having count(*) > 0))
      from public.siatomic_data x where x.id = any (v_sia)
    union all
    select 4, 'MIGRASI_LEGAL', x.status_migrasi <> 'SELESAI', concat_ws(', ', initcap(replace(x.status_migrasi, '_', ' ')), x.status_legal, x.teks_agunan)
      from public.daftar_migrasi_legal x where x.pk_id = p.id or x.pk_agunan_id = any (v_ag) or x.preview_id = any (v_prev) or x.siatomic_id = any (v_sia)
    union all
    select 5, 'PENDING_NOTARIS', x.status_pending_pengikatan <> 'SELESAI',
      concat_ws(', ', initcap(replace(x.status_pending_pengikatan, '_', ' ')), n.nama_notaris, 'covernote ' || nullif(x.nomor_covernote, ''),
        (select count(*) || ' agunan' from public.pending_notaris_agunan a where a.pending_id = x.id having count(*) > 0))
      from public.pending_notaris x left join public.notaris n on n.id = x.notaris_id where x.pk_id = p.id
    union all
    select 6, 'PENDING_MIGRASI', x.status_migrasi is distinct from 'SELESAI', concat_ws(', ', x.status_migrasi, x.penyebab_pending)
      from public.pending_migrasi x where x.pk_id = p.id
    union all
    select 7, 'PENGIKATAN', true, concat_ws(', ', x.actual_type, initcap(replace(x.status, '_', ' ')), 'APHT ' || nullif(x.nomor_apht, ''), 'covernote ' || nullif(x.covernote, ''))
      from public.agunan_pengikatan x where x.pk_agunan_id = any (v_ag) and x.status = 'DALAM_PROSES'
    union all
    select 8, 'ORDER_AGUNAN', true, concat_ws(' ', 'Dalam pengorderan:', x.jenis_agunan, coalesce(x.nomor_sertifikat, x.nomor_bpkb))
      from public.pk_agunan x where x.pk_id = p.id and x.status_order = 'DALAM_PROSES'
    union all
    select 9, 'ASURANSI', x.order_status = 'DIORDER', concat_ws(', ', x.jenis_asuransi, initcap(replace(x.order_status, '_', ' ')), 'polis ' || nullif(x.nomor_polis, ''))
      from public.pk_asuransi x where x.pk_id = p.id and (x.order_status in ('DIORDER', 'SUDAH_ADVIS', 'SELESAI') or nullif(x.nomor_polis, '') is not null)
    union all
    select 10, 'BAST', false, concat_ws(', ', x.jenis_bast, to_char(x.tanggal, 'DD/MM/YYYY')) from public.pk_bast x where x.pk_id = p.id
    union all
    select 11, 'SURAT_KELUAR', false, concat_ws(', ', 'Nomor ' || x.nomor_urut || '/' || x.tahun, x.keterangan) from public.surat_keluar x
      where (x.sumber = 'PK' and x.sumber_id = p.id)
        or (x.sumber = 'ORDER_NOTARIS' and x.sumber_id in (select id from public.agunan_pengikatan where pk_agunan_id = any (v_ag)))
    union all
    select 12, 'MIGRASI_LAMA', x.dihapus_at is null,
      concat_ws(', ', to_char(x.created_at at time zone 'Asia/Jakarta', 'DD/MM/YYYY'), case when x.dihapus_at is null then 'aktif' else 'sudah dihapus di aplikasi' end,
        (select count(*) || ' dokumen' from public.migrasi_dokumen m where m.migrasi_debitur_id = x.id having count(*) > 0))
      from public.migrasi_debitur x where x.pk_id = p.id
  )
  select coalesce(jsonb_agg(g order by g ->> 'urut'), '[]') into v_ikut from (
    select jsonb_build_object('urut', lpad(min(urut)::text, 2, '0'), 'kunci', kunci, 'jumlah', count(*), 'jalan', count(*) filter (where jalan),
      'rincian', jsonb_agg(teks order by jalan desc, teks)) g from d group by kunci) s;

  -- rekening sama tetapi dicatat sendiri di menu lain, tidak terhubung ke PK ini
  with d (kunci, jumlah) as (
    select 'BLOKIR', count(*) from public.request_buka_blokir where regexp_replace(nomor_rekening_pinjaman, '\D', '', 'g') = v_rek
    union all select 'REQUEST_ORDER', count(*) from public.request_order_agunan where regexp_replace(nomor_rekening_pinjaman, '\D', '', 'g') = v_rek and deleted_at is null
    union all select 'AGUNAN_LUNAS', count(*) from public.agunan_lunas_data where regexp_replace(nomor_rekening_pinjaman, '\D', '', 'g') = v_rek
    union all select 'DRAFT_SERAH_TERIMA', count(*) from public.draft_penyerahan_agunan_lunas where regexp_replace(nomor_rekening_pinjaman, '\D', '', 'g') = v_rek
    union all select 'SERAH_TERIMA', count(*) from public.serah_terima_agunan_lunas where regexp_replace(nomor_rekening_pinjaman, '\D', '', 'g') = v_rek
    union all select 'HISTORY_ORDER', count(*) from public.history_order_agunan_item where regexp_replace(rekening_pinjaman, '\D', '', 'g') = v_rek
    union all select 'SIATOMIC', count(*) from public.siatomic_data where regexp_replace(rekening_pinjaman, '\D', '', 'g') = v_rek and id <> all (v_sia)
    union all select 'PENDING_NOTARIS', count(*) from public.pending_notaris where regexp_replace(norek, '\D', '', 'g') = v_rek and pk_id is distinct from p.id
  )
  select coalesce(jsonb_agg(jsonb_build_object('kunci', kunci, 'jumlah', jumlah)), '[]') into v_tetap from d where jumlah > 0;

  return jsonb_build_object('ikut', v_ikut, 'tetap', v_tetap, 'isi', jsonb_build_object(
    'agunan', cardinality(v_ag),
    'pihak', (select count(*) from public.pk_related_party where pk_id = p.id),
    'asuransi', (select count(*) from public.pk_asuransi where pk_id = p.id),
    'dokumen', (select count(*) from public.pk_dokumen where pk_id = p.id)));
end $$;
revoke all on function public.cek_hapus_pk(uuid) from public, anon;
grant execute on function public.cek_hapus_pk(uuid) to authenticated;

-- Mengembalikan daftar berkas di penyimpanan yang harus ikut dihapus server: [{ember, jalur}]
create or replace function public.hapus_pk_semua(p_pk_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_ag uuid[]; v_master uuid[]; v_prev uuid[]; v_sia uuid[]; v_berkas jsonb; v_tabel text;
begin
  if not public.is_active_admin() then
    raise exception 'Akses ditolak: hanya Admin aktif yang dapat menghapus PK.' using errcode = '42501';
  end if;
  perform 1 from public.pk where id = p_pk_id for update;
  if not found then raise exception 'PK tidak ditemukan.' using errcode = 'P0002'; end if;
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(agunan_id) filter (where agunan_id is not null), '{}')
    into v_ag, v_master from public.pk_agunan where pk_id = p_pk_id;
  select coalesce(array_agg(id), '{}') into v_prev from public.preview_migrasi where pk_id = p_pk_id;
  select coalesce(array_agg(id), '{}') into v_sia from public.siatomic_data where pk_id = p_pk_id or preview_id = any (v_prev);

  select coalesce(jsonb_agg(jsonb_build_object('ember', ember, 'jalur', jalur)), '[]') into v_berkas from (
    select 'dokumen-paid-off' as ember, bds_path as jalur from public.pk_pelunasan where pk_id = p_pk_id
    union select 'siatomic-bukti', storage_path from public.siatomic_order_bukti where siatomic_id = any (v_sia)
    union select m.storage_bucket, m.storage_path from public.migrasi_dokumen m join public.migrasi_debitur d on d.id = m.migrasi_debitur_id where d.pk_id = p_pk_id
  ) b where nullif(jalur, '') is not null and nullif(ember, '') is not null;

  begin
    delete from public.daftar_migrasi_legal where pk_id = p_pk_id or pk_agunan_id = any (v_ag) or preview_id = any (v_prev) or siatomic_id = any (v_sia);
    delete from public.siatomic_data where id = any (v_sia);
    delete from public.preview_migrasi where pk_id = p_pk_id;
    delete from public.pending_notaris where pk_id = p_pk_id;
    delete from public.pending_migrasi where pk_id = p_pk_id;
    delete from public.migrasi_dokumen where migrasi_debitur_id in (select id from public.migrasi_debitur where pk_id = p_pk_id);
    delete from public.migrasi_debitur where pk_id = p_pk_id;
    delete from public.pk_pelunasan where pk_id = p_pk_id;
    delete from public.pk_bast_agunan where pk_agunan_id = any (v_ag);
    delete from public.surat_keluar where sumber = 'PK' and sumber_id = p_pk_id;
    delete from public.pk where id = p_pk_id;
    delete from public.agunan a where a.id = any (v_master) and not exists (select 1 from public.pk_agunan pa where pa.agunan_id = a.id);
  exception when foreign_key_violation then
    get stacked diagnostics v_tabel = table_name;
    raise exception 'PK belum bisa dihapus karena masih dipakai di data %. Tidak ada yang terhapus.', v_tabel using errcode = 'P0001';
  end;
  return v_berkas;
end $$;
revoke all on function public.hapus_pk_semua(uuid) from public, anon;
grant execute on function public.hapus_pk_semua(uuid) to authenticated;
