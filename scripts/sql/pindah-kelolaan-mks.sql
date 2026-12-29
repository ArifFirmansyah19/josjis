-- Pindah kelolaan MKS (MKS resign / diganti). Hanya Admin.
-- Memindahkan PK, pinjaman aktif RaportMU, pipeline, migrasi legal, pengajuan yang masih berjalan,
-- laporan AGF, dan agunan lunas yang belum diserahkan. Riwayat yang sudah selesai tetap atas nama MKS lama.
-- Unggahan RaportMU berikutnya yang masih memakai nama MKS lama otomatis diarahkan ke MKS baru (tabel mks_alihan).

create or replace function public.pindah_kelolaan_mks(p_dari uuid, p_ke uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_unit_dari uuid; v_unit_ke uuid; v_nama_dari text; v_nama_ke text;
  n_pk int; n_ra int; n_pipe int; n_legal int; n_order int; n_blokir int; n_agf int; n_lunas int;
begin
  if not public.is_active_admin() then
    raise exception 'Khusus Admin.';
  end if;
  if p_dari is null or p_ke is null or p_dari = p_ke then
    raise exception 'Pilih MKS lama dan MKS pengganti yang berbeda.';
  end if;

  select pg.unit_id, pg.nama into v_unit_dari, v_nama_dari from public.mks m join public.pegawai pg on pg.id = m.pegawai_id where m.id = p_dari;
  select pg.unit_id, pg.nama into v_unit_ke, v_nama_ke from public.mks m join public.pegawai pg on pg.id = m.pegawai_id where m.id = p_ke;
  if v_nama_dari is null or v_nama_ke is null then
    raise exception 'MKS tidak ditemukan.';
  end if;
  if v_unit_dari is distinct from v_unit_ke then
    raise exception 'MKS lama dan pengganti harus di unit yang sama.';
  end if;

  update public.pk set mks_id = p_ke where mks_id = p_dari;
  get diagnostics n_pk = row_count;

  update public.raportmu_aktif set mks_id = p_ke, nama_mks = upper(v_nama_ke),
    data = case when jsonb_typeof(data) = 'array' then jsonb_set(data, '{30}', to_jsonb(upper(v_nama_ke))) else data end
  where mks_id = p_dari;
  get diagnostics n_ra = row_count;

  update public.rencana_pipeline set mks_id = p_ke where mks_id = p_dari;
  get diagnostics n_pipe = row_count;

  update public.daftar_migrasi_legal set mks_penanggung_jawab_id = p_ke where mks_penanggung_jawab_id = p_dari;
  get diagnostics n_legal = row_count;

  update public.request_order_agunan set mks_id = p_ke
  where mks_id = p_dari and deleted_at is null and coalesce(status, '') not in ('SELESAI', 'DITOLAK');
  get diagnostics n_order = row_count;

  update public.request_buka_blokir set mks_id = p_ke
  where mks_id = p_dari and not (coalesce(status_dibuka, '') = 'DONE' and coalesce(status_pengembalian, '') = 'DONE');
  get diagnostics n_blokir = row_count;

  update public.laporan_agf set mks = initcap(lower(v_nama_ke))
  where unit_id = v_unit_dari and lower(btrim(mks)) = lower(btrim(v_nama_dari));
  get diagnostics n_agf = row_count;

  update public.agunan_lunas_data d set nama_mks = upper(v_nama_ke)
  where d.unit_id = v_unit_dari and upper(btrim(d.nama_mks)) = upper(btrim(v_nama_dari))
    and not exists (select 1 from public.serah_terima_agunan_lunas s where s.agunan_lunas_id = d.id);
  get diagnostics n_lunas = row_count;

  -- unggahan RaportMU berikutnya: nama MKS lama diarahkan ke pengganti
  update public.mks_alihan set mks_ke = p_ke where mks_ke = p_dari;
  insert into public.mks_alihan (unit_id, nama_asal, mks_dari, mks_ke)
  values (v_unit_dari, lower(btrim(regexp_replace(v_nama_dari, '\s+', ' ', 'g'))), p_dari, p_ke)
  on conflict (unit_id, nama_asal) do update set mks_dari = excluded.mks_dari, mks_ke = excluded.mks_ke, created_at = now();

  insert into public.audit_log (pengguna_id, unit_id, aksi, modul, deskripsi, data_sesudah, status, auth_user_id, nama_pengguna, peran, jumlah)
  select a.pengguna_id, v_unit_dari, 'PINDAH KELOLAAN', 'Master Data',
    'Memindahkan kelolaan ' || v_nama_dari || ' ke ' || v_nama_ke,
    jsonb_build_object('pk', n_pk, 'pinjaman_aktif', n_ra, 'pipeline', n_pipe, 'migrasi_legal', n_legal,
      'order_agunan', n_order, 'buka_blokir', n_blokir, 'laporan_agf', n_agf, 'agunan_lunas', n_lunas),
    'BERHASIL', a.auth_id, a.nama, a.peran, 1
  from public.audit_aktor() a;

  return jsonb_build_object('dari', v_nama_dari, 'ke', v_nama_ke, 'pk', n_pk, 'pinjaman_aktif', n_ra, 'pipeline', n_pipe,
    'migrasi_legal', n_legal, 'order_agunan', n_order, 'buka_blokir', n_blokir, 'laporan_agf', n_agf, 'agunan_lunas', n_lunas);
end $$;

revoke all on function public.pindah_kelolaan_mks(uuid, uuid) from public, anon;
grant execute on function public.pindah_kelolaan_mks(uuid, uuid) to authenticated;

-- Jumlah kelolaan per MKS untuk pratinjau sebelum dipindah.
create or replace function public.ringkas_kelolaan_mks(p_mks uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_unit uuid; v_nama text;
begin
  if not public.is_active_admin() then raise exception 'Khusus Admin.'; end if;
  select pg.unit_id, pg.nama into v_unit, v_nama from public.mks m join public.pegawai pg on pg.id = m.pegawai_id where m.id = p_mks;
  return jsonb_build_object(
    'pk', (select count(*) from public.pk where mks_id = p_mks),
    'pinjaman_aktif', (select count(*) from public.raportmu_aktif where mks_id = p_mks),
    'pipeline', (select count(*) from public.rencana_pipeline where mks_id = p_mks),
    'migrasi_legal', (select count(*) from public.daftar_migrasi_legal where mks_penanggung_jawab_id = p_mks),
    'order_agunan', (select count(*) from public.request_order_agunan where mks_id = p_mks and deleted_at is null and coalesce(status, '') not in ('SELESAI', 'DITOLAK')),
    'buka_blokir', (select count(*) from public.request_buka_blokir where mks_id = p_mks and not (coalesce(status_dibuka, '') = 'DONE' and coalesce(status_pengembalian, '') = 'DONE')),
    'laporan_agf', (select count(*) from public.laporan_agf where unit_id = v_unit and lower(btrim(mks)) = lower(btrim(v_nama))),
    'agunan_lunas', (select count(*) from public.agunan_lunas_data d where d.unit_id = v_unit and upper(btrim(d.nama_mks)) = upper(btrim(v_nama))
                      and not exists (select 1 from public.serah_terima_agunan_lunas s where s.agunan_lunas_id = d.id)));
end $$;
revoke all on function public.ringkas_kelolaan_mks(uuid) from public, anon;
grant execute on function public.ringkas_kelolaan_mks(uuid) to authenticated;

-- Unggahan RaportMU: nama MKS lama yang sudah dialihkan masuk ke MKS pengganti.
CREATE OR REPLACE FUNCTION public.raportmu_simpan_aktif(p_file_id text, p_posisi date, p_nama_file text, p_judul jsonb, p_baris jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_kini date; v_jumlah integer; v_asing text[];
begin
  perform pg_advisory_xact_lock(hashtext('raportmu_aktif'));
  if p_posisi is null or jsonb_typeof(p_baris) is distinct from 'array' or jsonb_array_length(p_baris) = 0 then
    raise exception 'Data RaportMU kosong atau tidak sesuai.';
  end if;

  select posisi into v_kini from public.raportmu_aktif_info;
  if v_kini > p_posisi then
    return jsonb_build_object('tersimpan', false, 'posisi', v_kini);
  end if;

  delete from public.raportmu_aktif where true;
  with baris as (
    select b.value as d, b.ordinality as urut,
      lower(btrim(regexp_replace(b.value ->> 3, '\s+', ' ', 'g'))) as nama_unit,
      lower(btrim(regexp_replace(coalesce(b.value ->> 30, ''), '\s+', ' ', 'g'))) as nama_mks
    from jsonb_array_elements(p_baris) with ordinality b
  ), petugas as (
    select pg.unit_id, lower(btrim(regexp_replace(pg.nama, '\s+', ' ', 'g'))) as nama, (array_agg(m.id))[1] as id
    from public.mks m join public.pegawai pg on pg.id = m.pegawai_id
    group by 1, 2 having count(*) = 1
  )
  insert into public.raportmu_aktif (unit_id, mks_id, rekening, nomor_aplikasi, nama, nama_mks, data)
  select u.id, coalesce(al.mks_ke, p.id), btrim(b.d ->> 5),
    nullif(upper(regexp_replace(coalesce(b.d ->> 43, ''), '\s+', '', 'g')), ''),
    btrim(b.d ->> 6), coalesce(upper(pga.nama), btrim(b.d ->> 30)),
    case when pga.nama is not null then jsonb_set(b.d, '{30}', to_jsonb(upper(pga.nama))) else b.d end
  from baris b
  join public.unit u on lower(u.nama_unit) = b.nama_unit
  left join petugas p on p.unit_id = u.id and p.nama = b.nama_mks
  left join public.mks_alihan al on al.unit_id = u.id and al.nama_asal = b.nama_mks
  left join public.mks ma on ma.id = al.mks_ke
  left join public.pegawai pga on pga.id = ma.pegawai_id
  order by b.urut;
  get diagnostics v_jumlah = row_count;
  if v_jumlah <> jsonb_array_length(p_baris) then
    raise exception 'Ada baris yang unitnya tidak dikenal (% dari % baris tersimpan).', v_jumlah, jsonb_array_length(p_baris);
  end if;

  select coalesce(array_agg(distinct coalesce(nullif(nama_mks, ''), '(nama MKS kosong)')), '{}')
    into v_asing from public.raportmu_aktif where mks_id is null;
  insert into public.raportmu_aktif_info as i (satu, file_id, posisi, nama_file, judul, jumlah, mks_asing, diperbarui_at)
  values (true, p_file_id, p_posisi, p_nama_file, p_judul, v_jumlah, v_asing, now())
  on conflict (satu) do update set file_id = excluded.file_id, posisi = excluded.posisi, nama_file = excluded.nama_file,
    judul = excluded.judul, jumlah = excluded.jumlah, mks_asing = excluded.mks_asing, diperbarui_at = excluded.diperbarui_at;
  return jsonb_build_object('tersimpan', true, 'posisi', p_posisi, 'jumlah', v_jumlah, 'mks_asing', to_jsonb(v_asing));
end $function$
;
