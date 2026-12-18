-- Rekening Mandiri milik pasangan debitur (tab Pasangan), dipakai juga oleh Update JAPS.
alter table public.pk
  add column if not exists pasangan_punya_rekening boolean,
  add column if not exists cif_pasangan text,
  add column if not exists rekening_tabungan_pasangan text;
comment on column public.pk.pasangan_punya_rekening is 'Pasangan punya rekening Mandiri? null = belum ditanyakan';
