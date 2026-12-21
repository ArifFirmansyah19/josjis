-- Nomor surat keluar yang dilepas (diubah / dihapus) langsung bisa dipakai lagi,
-- dan nomor surat penyerahan agunan lunas bisa diubah dari dua halaman.

create table if not exists public.surat_keluar_nomor_lepas (
  unit_id uuid not null references public.unit(id) on delete cascade,
  tahun integer not null,
  nomor_urut integer not null check (nomor_urut >= 1),
  dilepas_at timestamptz not null default now(),
  primary key (unit_id, tahun, nomor_urut)
);
alter table public.surat_keluar_nomor_lepas enable row level security;
drop policy if exists "admin baca nomor lepas" on public.surat_keluar_nomor_lepas;
create policy "admin baca nomor lepas" on public.surat_keluar_nomor_lepas
  for select to authenticated using (public.is_active_admin());

-- catat nomor yang tidak dipakai lagi, hapus catatan saat nomor dipakai
create or replace function public.trg_surat_keluar_nomor_lepas()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    if tg_op = 'DELETE' or (old.unit_id, old.tahun, old.nomor_urut) is distinct from (new.unit_id, new.tahun, new.nomor_urut) then
      insert into public.surat_keluar_nomor_lepas (unit_id, tahun, nomor_urut)
      values (old.unit_id, old.tahun, old.nomor_urut)
      on conflict do nothing;
    end if;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    delete from public.surat_keluar_nomor_lepas
     where unit_id = new.unit_id and tahun = new.tahun and nomor_urut = new.nomor_urut;
  end if;
  return null;
end;
$$;
revoke all on function public.trg_surat_keluar_nomor_lepas() from public, anon, authenticated;

drop trigger if exists surat_keluar_nomor_lepas on public.surat_keluar;
create trigger surat_keluar_nomor_lepas
after insert or update of unit_id, tahun, nomor_urut or delete on public.surat_keluar
for each row execute function public.trg_surat_keluar_nomor_lepas();

-- nomor lepas terkecil yang benar-benar kosong (tidak di register, tidak dipegang draft BAST)
create or replace function public._nomor_lepas_surat(p_unit_id uuid, p_tahun integer)
returns integer
language sql
stable
security definer
set search_path to ''
as $$
  select min(l.nomor_urut)
    from public.surat_keluar_nomor_lepas l
   where l.unit_id = p_unit_id and l.tahun = p_tahun
     and not exists (select 1 from public.surat_keluar s
                      where s.unit_id = l.unit_id and s.tahun = l.tahun and s.nomor_urut = l.nomor_urut)
     and not exists (select 1 from public.draft_penyerahan_agunan_lunas d
                      where d.unit_id = l.unit_id and d.tahun_surat = l.tahun and d.nomor_urut_surat = l.nomor_urut)
$$;
revoke all on function public._nomor_lepas_surat(uuid, integer) from public, anon, authenticated;

create or replace function public._get_next_surat_keluar_number_internal(p_unit_id uuid, p_tahun integer)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_awal integer;
  v_akhir integer;
  v_nomor integer;
begin
  if p_unit_id is null or p_tahun is null or p_tahun < 2000 or p_tahun > 2200 then
    raise exception 'Unit dan tahun surat tidak valid.' using errcode = '22023';
  end if;

  insert into public.surat_keluar_counter (unit_id, tahun, nomor_awal, nomor_terakhir)
  values (p_unit_id, p_tahun, 1, 0)
  on conflict (unit_id, tahun) do nothing;

  select nomor_awal, nomor_terakhir into v_awal, v_akhir
    from public.surat_keluar_counter
   where unit_id = p_unit_id and tahun = p_tahun
     for update;
  if not found then
    raise exception 'Counter nomor surat tidak ditemukan.';
  end if;

  -- nomor yang baru dilepas dipakai lebih dulu
  v_nomor := public._nomor_lepas_surat(p_unit_id, p_tahun);
  if v_nomor is not null then
    return v_nomor;
  end if;

  v_nomor := case when v_akhir < v_awal then v_awal else v_akhir + 1 end;
  update public.surat_keluar_counter
     set nomor_terakhir = v_nomor, updated_at = now()
   where unit_id = p_unit_id and tahun = p_tahun;
  return v_nomor;
end;
$$;
revoke all on function public._get_next_surat_keluar_number_internal(uuid, integer) from public, anon, authenticated;

create or replace function public.get_next_surat_keluar_number(p_unit_id uuid, p_tahun integer)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.is_active_admin() then
    raise exception 'Akses ditolak: hanya Admin aktif yang boleh membuat nomor surat.' using errcode = '42501';
  end if;
  return public._get_next_surat_keluar_number_internal(p_unit_id, p_tahun);
end;
$$;

create or replace function public.get_next_surat_keluar_number(p_unit_id uuid, p_tahun integer, p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
begin
  if p_user_id is null or not exists (
    select 1 from public.user_profiles up
     where up.user_id = p_user_id and upper(trim(up.role)) = 'ADMIN' and upper(trim(up.status)) = 'AKTIF'
  ) then
    raise exception 'Akses ditolak: hanya Admin aktif yang boleh membuat nomor surat.' using errcode = '42501';
  end if;
  return public._get_next_surat_keluar_number_internal(p_unit_id, p_tahun);
end;
$$;

-- nomor berikutnya (hanya melihat, tidak memakai)
create or replace function public.peek_next_nomor_surat(p_kode_unit text, p_tahun integer)
returns integer
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_unit uuid;
  v_awal integer;
  v_akhir integer;
  v_next integer := 1;
  v_draft integer;
  v_lepas integer;
begin
  select id into v_unit from public.unit where kode_unit = p_kode_unit;
  if v_unit is null then
    return null;
  end if;
  if not (public.is_active_admin() or v_unit = public.pk_unit_mks_saya()) then
    return null;
  end if;
  v_lepas := public._nomor_lepas_surat(v_unit, p_tahun);
  if v_lepas is not null then
    return v_lepas;
  end if;
  select nomor_awal, nomor_terakhir into v_awal, v_akhir
    from public.surat_keluar_counter where unit_id = v_unit and tahun = p_tahun;
  if found then
    v_next := case when v_akhir < v_awal then v_awal else v_akhir + 1 end;
  end if;
  select max(nomor_urut_surat) into v_draft
    from public.draft_penyerahan_agunan_lunas
   where unit_id = v_unit and tahun_surat = p_tahun;
  return greatest(v_next, coalesce(v_draft, 0) + 1);
end;
$$;

create or replace function public.info_nomor_pk(p_pk_id uuid, p_unit_id uuid, p_tahun integer)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare v_own integer; v_c record; v_next integer;
begin
  if not (public.is_active_admin() or public.pk_boleh_edit_mks(p_pk_id)) then
    raise exception 'Akses ditolak.' using errcode = '42501';
  end if;
  select nomor_urut into v_own from surat_keluar where sumber = 'PK' and sumber_id = p_pk_id and tahun = p_tahun;
  v_next := public._nomor_lepas_surat(p_unit_id, p_tahun);
  if v_next is null then
    select nomor_awal, nomor_terakhir into v_c from surat_keluar_counter where unit_id = p_unit_id and tahun = p_tahun;
    if found then v_next := case when v_c.nomor_terakhir < v_c.nomor_awal then v_c.nomor_awal else v_c.nomor_terakhir + 1 end;
    else v_next := 1; end if;
  end if;
  return jsonb_build_object('own', v_own, 'next', v_next);
end $$;

-- inti: ubah nomor / tanggal surat; data penyerahan agunan lunas yang terhubung ikut berubah
create or replace function public._ubah_nomor_surat_keluar(p_id uuid, p_tanggal date, p_nomor integer)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  r public.surat_keluar%rowtype;
  v_nomor integer;
  v_tanggal date;
  v_hari text;
  v_st integer := 0;
begin
  select * into r from public.surat_keluar where id = p_id for update;
  if not found then
    raise exception 'Surat tidak ditemukan atau sudah dihapus.' using errcode = 'P0002';
  end if;

  v_nomor := coalesce(p_nomor, r.nomor_urut);
  v_tanggal := coalesce(p_tanggal, r.tanggal);
  if extract(year from v_tanggal)::integer <> r.tahun then
    raise exception 'Tanggal harus tetap di tahun % (sesuai tahun nomor surat).', r.tahun using errcode = '22023';
  end if;

  if v_nomor <> r.nomor_urut then
    if v_nomor < 1 then raise exception 'Nomor surat minimal 1.' using errcode = '22023'; end if;
    if exists (select 1 from public.surat_keluar s
                where s.unit_id = r.unit_id and s.tahun = r.tahun and s.nomor_urut = v_nomor and s.id <> r.id) then
      raise exception 'Nomor % tahun % sudah dipakai.', v_nomor, r.tahun using errcode = '23505';
    end if;
    if exists (select 1 from public.draft_penyerahan_agunan_lunas d
                where d.unit_id = r.unit_id and d.tahun_surat = r.tahun and d.nomor_urut_surat = v_nomor) then
      raise exception 'Nomor % tahun % sedang dipegang draft BAST penyerahan agunan lunas.', v_nomor, r.tahun using errcode = '23505';
    end if;
    insert into public.surat_keluar_counter (unit_id, tahun, nomor_awal, nomor_terakhir)
    values (r.unit_id, r.tahun, 1, 0)
    on conflict (unit_id, tahun) do nothing;
    update public.surat_keluar_counter
       set nomor_terakhir = greatest(nomor_terakhir, v_nomor), updated_at = now()
     where unit_id = r.unit_id and tahun = r.tahun;
  end if;

  v_hari := case extract(dow from v_tanggal)::integer
    when 0 then 'Minggu' when 1 then 'Senin' when 2 then 'Selasa' when 3 then 'Rabu'
    when 4 then 'Kamis' when 5 then 'Jumat' when 6 then 'Sabtu' end;

  update public.surat_keluar
     set nomor_urut = v_nomor, tanggal = v_tanggal, hari = v_hari, updated_at = now()
   where id = r.id;

  -- penyerahan agunan lunas yang memakai surat ini
  update public.serah_terima_agunan_lunas s
     set nomor_urut_surat = v_nomor,
         tanggal_penyerahan = v_tanggal,
         nomor_bast = case
           when s.nomor_bast is null then null
           else regexp_replace(s.nomor_bast, '/0*' || r.nomor_urut || '/(\d{4})$', '/' || v_nomor || '/\1')
         end,
         data_lengkap = case
           when s.data_lengkap ? 'form' and s.data_lengkap->'form' ? 'nomorUrut'
             then jsonb_set(jsonb_set(s.data_lengkap, '{form,nomorUrut}', to_jsonb(v_nomor::text)),
                            '{form,tanggal}', to_jsonb(v_tanggal::text))
           else s.data_lengkap
         end,
         updated_at = now()
   where s.surat_keluar_id = r.id;
  get diagnostics v_st = row_count;

  return jsonb_build_object('id', r.id, 'tahun', r.tahun, 'nomor_urut', v_nomor, 'nomor_lama', r.nomor_urut,
                            'tanggal', v_tanggal, 'serah_terima_diubah', v_st);
end;
$$;
revoke all on function public._ubah_nomor_surat_keluar(uuid, date, integer) from public, anon, authenticated;

-- dari halaman Surat Keluar
create or replace function public.ubah_surat_keluar(p_id uuid, p_tanggal date, p_keterangan text, p_tujuan text, p_nomor integer default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_ket text := nullif(trim(p_keterangan), '');
  v_tuj text := nullif(trim(p_tujuan), '');
  v_res jsonb;
begin
  if not public.is_active_admin() then
    raise exception 'Akses ditolak: hanya Admin aktif yang dapat mengubah surat keluar.' using errcode = '42501';
  end if;
  if p_tanggal is null then raise exception 'Tanggal surat wajib diisi.' using errcode = '22023'; end if;
  if v_ket is null then raise exception 'Keterangan wajib diisi.' using errcode = '22023'; end if;
  if v_tuj is null then raise exception 'Tujuan wajib diisi.' using errcode = '22023'; end if;

  v_res := public._ubah_nomor_surat_keluar(p_id, p_tanggal, p_nomor);
  update public.surat_keluar set keterangan = v_ket, tujuan = v_tuj, updated_at = now() where id = p_id;
  return v_res;
end;
$$;

-- dari halaman Serah Terima Agunan Lunas
create or replace function public.ubah_nomor_serah_terima_agunan_lunas(p_id uuid, p_nomor integer, p_tanggal date default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  s public.serah_terima_agunan_lunas%rowtype;
  v_hari text;
  v_tanggal date;
begin
  if not public.is_active_admin() then
    raise exception 'Akses ditolak: hanya Admin aktif yang dapat mengubah nomor surat.' using errcode = '42501';
  end if;
  if p_nomor is null or p_nomor < 1 then
    raise exception 'Nomor surat minimal 1.' using errcode = '22023';
  end if;
  select * into s from public.serah_terima_agunan_lunas where id = p_id for update;
  if not found then
    raise exception 'Data serah terima tidak ditemukan.' using errcode = 'P0002';
  end if;

  if s.surat_keluar_id is not null and exists (select 1 from public.surat_keluar where id = s.surat_keluar_id) then
    return public._ubah_nomor_surat_keluar(s.surat_keluar_id, p_tanggal, p_nomor);
  end if;

  -- belum tercatat di Surat Keluar: catat sekarang dengan nomor ini
  v_tanggal := coalesce(p_tanggal, s.tanggal_penyerahan);
  if exists (select 1 from public.surat_keluar k
              where k.unit_id = s.unit_id and k.tahun = extract(year from v_tanggal)::integer and k.nomor_urut = p_nomor) then
    raise exception 'Nomor % tahun % sudah dipakai.', p_nomor, extract(year from v_tanggal)::integer using errcode = '23505';
  end if;
  v_hari := case extract(dow from v_tanggal)::integer
    when 0 then 'Minggu' when 1 then 'Senin' when 2 then 'Selasa' when 3 then 'Rabu'
    when 4 then 'Kamis' when 5 then 'Jumat' when 6 then 'Sabtu' end;
  insert into public.surat_keluar_counter (unit_id, tahun, nomor_awal, nomor_terakhir)
  values (s.unit_id, extract(year from v_tanggal)::integer, 1, 0)
  on conflict (unit_id, tahun) do nothing;
  update public.surat_keluar_counter
     set nomor_terakhir = greatest(nomor_terakhir, p_nomor), updated_at = now()
   where unit_id = s.unit_id and tahun = extract(year from v_tanggal)::integer;
  insert into public.surat_keluar (unit_id, tahun, nomor_urut, tanggal, hari, keterangan, tujuan, sumber, sumber_id)
  values (s.unit_id, extract(year from v_tanggal)::integer, p_nomor, v_tanggal, v_hari,
          'BAST PENYERAHAN AGUNAN LUNAS (' || upper(trim(s.nama_debitur)) || ')', 'YBS',
          'SERAH_TERIMA_AGUNAN_LUNAS', s.id)
  returning id into s.surat_keluar_id;
  update public.serah_terima_agunan_lunas
     set surat_keluar_id = s.surat_keluar_id, tahun_surat = extract(year from v_tanggal)::integer,
         nomor_urut_surat = p_nomor, tanggal_penyerahan = v_tanggal, updated_at = now()
   where id = s.id;
  return jsonb_build_object('id', s.surat_keluar_id, 'tahun', extract(year from v_tanggal)::integer,
                            'nomor_urut', p_nomor, 'serah_terima_diubah', 1);
end;
$$;
revoke all on function public.ubah_nomor_serah_terima_agunan_lunas(uuid, integer, date) from public, anon;
grant execute on function public.ubah_nomor_serah_terima_agunan_lunas(uuid, integer, date) to authenticated;
