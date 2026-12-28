-- Agunan Lunas: alamat debitur/pasangan/pihak lain, rincian agunan (utama & moral), dan data Hak Tanggungan
alter table public.agunan_lunas_data
  add column if not exists alamat_debitur jsonb,
  add column if not exists alamat_pasangan jsonb,
  add column if not exists agunan_rinci jsonb not null default '[]'::jsonb,
  add column if not exists ada_ht boolean not null default false;

alter table public.agunan_lunas_data
  drop constraint if exists agunan_lunas_data_agunan_rinci_array,
  add constraint agunan_lunas_data_agunan_rinci_array check (jsonb_typeof(agunan_rinci) = 'array');

alter table public.agunan_lunas_pihak_lain
  add column if not exists hubungan text,
  add column if not exists alamat jsonb;

comment on column public.agunan_lunas_data.alamat_debitur is 'Alamat debitur: {jalan, rt, rw, desa, kecamatan, kabupaten}';
comment on column public.agunan_lunas_data.alamat_pasangan is 'Alamat pasangan: {sumber: ""|DEBITUR|PIHAK1, jalan, rt, rw, desa, kecamatan, kabupaten}';
comment on column public.agunan_lunas_data.agunan_rinci is 'Daftar agunan: [{peran UTAMA|MORAL, jenis, nomor, atas_nama, luas, tanggal_pembukuan, desa, kecamatan, kabupaten, provinsi, ht, peringkat, nomor_ht, tanggal_apht}]';
comment on column public.agunan_lunas_data.ada_ht is 'Ada Hak Tanggungan (APHT) atas agunan';
comment on column public.agunan_lunas_pihak_lain.alamat is 'Alamat pihak lain: {sumber: ""|DEBITUR|PASANGAN|PIHAK1, jalan, rt, rw, desa, kecamatan, kabupaten}';
