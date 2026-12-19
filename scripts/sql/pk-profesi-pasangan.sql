-- Pekerjaan pasangan debitur (tab Pasangan dan template Excel PK). Sudah dijalankan di Supabase 19-12-2026.
alter table public.pk add column if not exists profesi_pasangan text;
comment on column public.pk.profesi_pasangan is 'Pekerjaan pasangan debitur (tab Pasangan dan template Excel PK)';
