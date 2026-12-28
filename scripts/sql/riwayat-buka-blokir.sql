-- Riwayat pembukaan blokir: catatan lengkap yang tetap ada walaupun data di List Pembukaan Blokir sudah terhapus.
create table if not exists public.riwayat_buka_blokir (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  unit_id uuid,
  mks_id uuid,
  nama_mks text,
  pemohon_nama text,
  tanggal date,
  nama_debitur text,
  nomor_rekening_pinjaman text,
  nomor_rekening_tabungan text,
  blokiran_awal numeric,
  blokiran_dibuka numeric,
  dikembalikan numeric,
  tujuan_bb text,
  status_dibuka text,
  status_pengembalian text,
  sudah_bayar boolean not null default false,
  diajukan_at timestamptz,
  dibuka_at timestamptz,
  dibuka_oleh_nama text,
  ditutup_at timestamptz,
  ditutup_oleh_nama text,
  bayar_at timestamptz,
  bayar_oleh_nama text,
  dihapus_at timestamptz,
  kejadian jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists riwayat_buka_blokir_unit_idx on public.riwayat_buka_blokir (unit_id, tanggal desc);
create index if not exists riwayat_buka_blokir_mks_idx on public.riwayat_buka_blokir (mks_id);

alter table public.riwayat_buka_blokir enable row level security;
revoke all on public.riwayat_buka_blokir from anon, authenticated;
-- dibaca lewat API server (service role) yang memeriksa hak Admin / MKS

create or replace function public.nama_pengguna_auth(p_user uuid)
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select pg.nama
  from public.pengguna p
  join public.pegawai pg on pg.id = p.pegawai_id
  where p.auth_user_id = p_user
  limit 1
$$;
revoke all on function public.nama_pengguna_auth(uuid) from public, anon, authenticated;

create or replace function public.nama_mks_blokir(p_mks uuid)
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select pg.nama from public.mks m join public.pegawai pg on pg.id = m.pegawai_id where m.id = p_mks limit 1
$$;
revoke all on function public.nama_mks_blokir(uuid) from public, anon, authenticated;

create or replace function public.catat_riwayat_buka_blokir()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r public.request_buka_blokir%rowtype;
  ev jsonb := '[]'::jsonb;
  sekarang timestamptz := now();
begin
  if tg_op = 'DELETE' then
    update public.riwayat_buka_blokir
       set dihapus_at = sekarang,
           updated_at = sekarang,
           kejadian = kejadian || jsonb_build_array(jsonb_build_object(
             'waktu', sekarang,
             'aksi', case when old.status_pengembalian = 'DONE' and old.sudah_bayar
                          then 'Dihapus otomatis dari list (sudah ditutup & sudah bayar)'
                          else 'Dihapus dari list' end))
     where request_id = old.id;
    return old;
  end if;

  r := new;

  if tg_op = 'INSERT' then
    ev := jsonb_build_array(jsonb_build_object('waktu', coalesce(r.created_at, sekarang), 'aksi', 'Dicatat', 'oleh', r.pemohon_nama,
            'ket', 'Awal ' || coalesce(r.blokiran_awal, 0)::text || ', dibuka ' || coalesce(r.blokiran_dibuka, 0)::text));
    if r.status_dibuka = 'DONE' then
      ev := ev || jsonb_build_array(jsonb_build_object('waktu', coalesce(r.status_dibuka_at, sekarang), 'aksi', 'Blokiran dibuka',
              'oleh', public.nama_pengguna_auth(r.status_dibuka_oleh)));
    end if;
  else
    if new.status_dibuka is distinct from old.status_dibuka then
      ev := ev || jsonb_build_array(jsonb_build_object('waktu', sekarang,
              'aksi', case when new.status_dibuka = 'DONE' then 'Blokiran dibuka' else 'Status dibuka dibatalkan' end,
              'oleh', public.nama_pengguna_auth(coalesce(new.status_dibuka_oleh, auth.uid()))));
    end if;
    if new.status_pengembalian is distinct from old.status_pengembalian then
      ev := ev || jsonb_build_array(jsonb_build_object('waktu', sekarang,
              'aksi', case when new.status_pengembalian = 'DONE' then 'Blokiran ditutup' else 'Penutupan dibatalkan' end,
              'oleh', public.nama_pengguna_auth(coalesce(new.status_pengembalian_oleh, auth.uid()))));
    end if;
    if new.sudah_bayar is distinct from old.sudah_bayar then
      ev := ev || jsonb_build_array(jsonb_build_object('waktu', sekarang,
              'aksi', case when new.sudah_bayar then 'Ditandai sudah bayar' else 'Ditandai belum bayar' end,
              'oleh', public.nama_pengguna_auth(coalesce(new.sudah_bayar_oleh, auth.uid()))));
    end if;
    if new.blokiran_awal is distinct from old.blokiran_awal
       or new.blokiran_dibuka is distinct from old.blokiran_dibuka
       or new.dikembalikan is distinct from old.dikembalikan then
      ev := ev || jsonb_build_array(jsonb_build_object('waktu', sekarang, 'aksi', 'Nominal diubah',
              'ket', 'Awal ' || coalesce(old.blokiran_awal, 0)::text || ' → ' || coalesce(new.blokiran_awal, 0)::text
                     || ', dibuka ' || coalesce(old.blokiran_dibuka, 0)::text || ' → ' || coalesce(new.blokiran_dibuka, 0)::text));
    end if;
    if new.is_locked is distinct from old.is_locked then
      ev := ev || jsonb_build_array(jsonb_build_object('waktu', sekarang,
              'aksi', case when new.is_locked then 'Dikunci' else 'Kunci dibuka' end,
              'oleh', public.nama_pengguna_auth(case when new.is_locked then new.locked_by else new.unlocked_by end),
              'ket', case when new.is_locked then null else new.unlock_reason end));
    end if;
  end if;

  insert into public.riwayat_buka_blokir as h (
    request_id, unit_id, mks_id, nama_mks, pemohon_nama, tanggal, nama_debitur,
    nomor_rekening_pinjaman, nomor_rekening_tabungan, blokiran_awal, blokiran_dibuka, dikembalikan, tujuan_bb,
    status_dibuka, status_pengembalian, sudah_bayar, diajukan_at,
    dibuka_at, dibuka_oleh_nama, ditutup_at, ditutup_oleh_nama, bayar_at, bayar_oleh_nama, kejadian
  ) values (
    r.id, r.unit_id, r.mks_id, public.nama_mks_blokir(r.mks_id), r.pemohon_nama, r.tanggal, r.nama_debitur,
    r.nomor_rekening_pinjaman, r.nomor_rekening_tabungan, r.blokiran_awal, r.blokiran_dibuka, r.dikembalikan, r.tujuan_bb,
    r.status_dibuka, r.status_pengembalian, coalesce(r.sudah_bayar, false), r.created_at,
    r.status_dibuka_at, public.nama_pengguna_auth(r.status_dibuka_oleh),
    r.status_pengembalian_at, public.nama_pengguna_auth(r.status_pengembalian_oleh),
    r.sudah_bayar_at, public.nama_pengguna_auth(r.sudah_bayar_oleh), ev
  )
  on conflict (request_id) do update set
    unit_id = excluded.unit_id,
    mks_id = excluded.mks_id,
    nama_mks = coalesce(excluded.nama_mks, h.nama_mks),
    pemohon_nama = excluded.pemohon_nama,
    tanggal = excluded.tanggal,
    nama_debitur = excluded.nama_debitur,
    nomor_rekening_pinjaman = excluded.nomor_rekening_pinjaman,
    nomor_rekening_tabungan = excluded.nomor_rekening_tabungan,
    blokiran_awal = excluded.blokiran_awal,
    blokiran_dibuka = excluded.blokiran_dibuka,
    dikembalikan = excluded.dikembalikan,
    tujuan_bb = excluded.tujuan_bb,
    status_dibuka = excluded.status_dibuka,
    status_pengembalian = excluded.status_pengembalian,
    sudah_bayar = excluded.sudah_bayar,
    dibuka_at = excluded.dibuka_at,
    dibuka_oleh_nama = coalesce(excluded.dibuka_oleh_nama, case when excluded.dibuka_at is null then null else h.dibuka_oleh_nama end),
    ditutup_at = excluded.ditutup_at,
    ditutup_oleh_nama = coalesce(excluded.ditutup_oleh_nama, case when excluded.ditutup_at is null then null else h.ditutup_oleh_nama end),
    bayar_at = excluded.bayar_at,
    bayar_oleh_nama = coalesce(excluded.bayar_oleh_nama, case when excluded.bayar_at is null then null else h.bayar_oleh_nama end),
    dihapus_at = null,
    kejadian = h.kejadian || excluded.kejadian,
    updated_at = sekarang;

  return new;
end;
$function$;

drop trigger if exists trg_riwayat_buka_blokir on public.request_buka_blokir;
create trigger trg_riwayat_buka_blokir
  after insert or update or delete on public.request_buka_blokir
  for each row execute function public.catat_riwayat_buka_blokir();

-- isi riwayat dari data yang sudah ada
insert into public.riwayat_buka_blokir (
  request_id, unit_id, mks_id, nama_mks, pemohon_nama, tanggal, nama_debitur,
  nomor_rekening_pinjaman, nomor_rekening_tabungan, blokiran_awal, blokiran_dibuka, dikembalikan, tujuan_bb,
  status_dibuka, status_pengembalian, sudah_bayar, diajukan_at,
  dibuka_at, dibuka_oleh_nama, ditutup_at, ditutup_oleh_nama, bayar_at, bayar_oleh_nama, kejadian
)
select r.id, r.unit_id, r.mks_id, public.nama_mks_blokir(r.mks_id), r.pemohon_nama, r.tanggal, r.nama_debitur,
       r.nomor_rekening_pinjaman, r.nomor_rekening_tabungan, r.blokiran_awal, r.blokiran_dibuka, r.dikembalikan, r.tujuan_bb,
       r.status_dibuka, r.status_pengembalian, r.sudah_bayar, r.created_at,
       r.status_dibuka_at, public.nama_pengguna_auth(r.status_dibuka_oleh),
       r.status_pengembalian_at, public.nama_pengguna_auth(r.status_pengembalian_oleh),
       r.sudah_bayar_at, public.nama_pengguna_auth(r.sudah_bayar_oleh),
       (select coalesce(jsonb_agg(e order by e->>'waktu'), '[]'::jsonb) from (
          select jsonb_build_object('waktu', r.created_at, 'aksi', 'Dicatat', 'oleh', r.pemohon_nama) e
          union all select jsonb_build_object('waktu', r.status_dibuka_at, 'aksi', 'Blokiran dibuka', 'oleh', public.nama_pengguna_auth(r.status_dibuka_oleh)) where r.status_dibuka_at is not null
          union all select jsonb_build_object('waktu', r.status_pengembalian_at, 'aksi', 'Blokiran ditutup', 'oleh', public.nama_pengguna_auth(r.status_pengembalian_oleh)) where r.status_pengembalian_at is not null
          union all select jsonb_build_object('waktu', r.sudah_bayar_at, 'aksi', 'Ditandai sudah bayar', 'oleh', public.nama_pengguna_auth(r.sudah_bayar_oleh)) where r.sudah_bayar_at is not null
       ) x)
from public.request_buka_blokir r
on conflict (request_id) do nothing;
