-- Cover AJK: data order AMFS (isian manual per debitur) dan data PK tambahan untuk formulir AMFS

alter table public.cover_ajk add column if not exists order_amfs jsonb not null default '{}'::jsonb;
alter table public.cover_ajk add column if not exists order_amfs_at timestamptz;

drop function if exists public.cover_ajk_pk(uuid);

create function public.cover_ajk_pk(p_unit_id uuid)
returns table(
  id uuid, unit_id uuid, nama_debitur text, nomor_pk text, rekening_kredit text, nomor_ktp text, cif text,
  nomor_aplikasi text, tanggal_lahir date, tanggal_pk date, jangka_waktu integer, limit_kredit numeric,
  tempat_lahir text, jenis_kelamin text, profesi text, bunga_per_tahun numeric,
  alamat_jalan text, rt text, rw text, alamat_desa_kelurahan text, alamat_kecamatan text, alamat_kabupaten text,
  jenis_pinjaman text
)
language plpgsql
stable security definer
set search_path to ''
as $function$
begin
  if not (public.is_active_admin() or p_unit_id = public.pengawas_unit_saya()) then
    raise exception 'Akses ditolak.' using errcode = '42501';
  end if;
  return query
  select p.id, p.unit_id, p.nama_debitur, p.nomor_pk, p.rekening_kredit, p.nomor_ktp, p.cif,
         p.nomor_aplikasi, p.tanggal_lahir, p.tanggal_pk, p.jangka_waktu, p.limit_kredit,
         p.tempat_lahir, p.jenis_kelamin, p.profesi, p.bunga_per_tahun,
         p.alamat_jalan, p.rt, p.rw, p.alamat_desa_kelurahan, p.alamat_kecamatan, p.alamat_kabupaten,
         p.jenis_pinjaman
    from public.pk p
   where p.unit_id = p_unit_id
     and exists (
       select 1 from public.cover_ajk c
        where c.unit_id = p_unit_id
          and ((public._norm_rek(p.rekening_kredit) <> '' and public._norm_rek(p.rekening_kredit) = public._norm_rek(c.acctno))
            or (public._norm_rek(p.nomor_ktp) <> '' and public._norm_rek(p.nomor_ktp) = public._norm_rek(c.nik))
            or (coalesce(p.cif, '') <> '' and public._norm_rek(p.cif) = public._norm_rek(c.cifno))
            or (coalesce(p.nomor_aplikasi, '') <> '' and upper(btrim(p.nomor_aplikasi)) = upper(btrim(c.nomor_aplikasi)))))
   order by p.tanggal_pk desc nulls last;
end $function$;

revoke all on function public.cover_ajk_pk(uuid) from public, anon;
grant execute on function public.cover_ajk_pk(uuid) to authenticated, service_role;
