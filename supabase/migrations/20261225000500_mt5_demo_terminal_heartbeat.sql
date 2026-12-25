-- Private terminal heartbeat and daily closed-PnL state for the demo execution gate.
create table if not exists public.mt5_terminal_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_login text not null check (account_login = '53352047'),
  server text not null check (server = 'Alpari-MT5-Demo'),
  currency text not null check (currency = 'USD'),
  is_demo boolean not null default false check (is_demo = true),
  ea_magic bigint not null check (ea_magic = 26122501),
  equity numeric(20,2) not null check (equity > 0),
  daily_closed_pnl_usd numeric(20,2) not null,
  own_open_positions integer not null check (own_open_positions between 0 and 100),
  terminal_connected boolean not null default true,
  execution_enabled boolean not null default false,
  trading_allowed boolean not null default false,
  heartbeat_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.mt5_terminal_state enable row level security;
revoke all on table public.mt5_terminal_state from anon, authenticated;
grant all on table public.mt5_terminal_state to service_role;
comment on table public.mt5_terminal_state is
  'Private terminal heartbeat and EA-magic daily closed PnL used as a fail-closed demo execution gate.';
