-- Menu Pengingat (to do list pribadi). Sudah diterapkan sebagai migrasi "pengingat_todo".
create table public.pengingat (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  teks text not null check (length(btrim(teks)) between 1 and 1000),
  selesai boolean not null default false,
  selesai_at timestamptz,
  created_at timestamptz not null default now()
);
create index pengingat_user_idx on public.pengingat (auth_user_id, selesai, created_at);
alter table public.pengingat enable row level security;
create policy pengingat_milik_sendiri on public.pengingat for all to authenticated
  using (auth_user_id = (select auth.uid())) with check (auth_user_id = (select auth.uid()));
create or replace function public.pengingat_atur_selesai() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.selesai and (tg_op = 'INSERT' or not old.selesai) then new.selesai_at := now();
  elsif not new.selesai then new.selesai_at := null;
  end if;
  return new;
end $$;
create trigger pengingat_atur_selesai before insert or update of selesai on public.pengingat
  for each row execute function public.pengingat_atur_selesai();
grant select, insert, update, delete on public.pengingat to authenticated;
-- 00.00 WIB: yang sudah dicentang dihapus
select cron.schedule('hapus-pengingat-selesai', '0 17 * * *', $$delete from public.pengingat where selesai$$);
