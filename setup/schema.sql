begin;
create table public.manuals (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 title text not null check (length(trim(title)) between 1 and 150),
 body text not null check (length(trim(body)) between 1 and 50000),
 created_at timestamptz not null default now()
);
alter table public.manuals enable row level security;
revoke all on public.manuals from anon, authenticated;
grant select,insert on public.manuals to authenticated;
create policy read_own on public.manuals for select to authenticated using (owner_id = (select auth.uid()));
create policy insert_own on public.manuals for insert to authenticated with check (owner_id = (select auth.uid()));
commit;
