create table if not exists public.scanner_state (
  id boolean primary key default true check (id = true),
  next_offset integer not null default 0 check (next_offset >= 0),
  updated_at timestamptz not null default now()
);
alter table public.scanner_state enable row level security;
revoke all on table public.scanner_state from anon, authenticated;
grant all on table public.scanner_state to service_role;
insert into public.scanner_state (id, next_offset) values (true, 0)
on conflict (id) do nothing;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
