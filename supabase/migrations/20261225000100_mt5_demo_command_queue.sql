-- Demo-only MT5 execution queue foundation.
-- This migration is intentionally staged in a feature branch and is NOT applied to production.
-- The existing mt5-readonly-bridge and account snapshot table remain unchanged.

create table if not exists public.mt5_order_commands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_login text not null check (account_login = '53352047'),
  server text not null check (server = 'Alpari-MT5-Demo'),
  command_type text not null check (command_type in ('market_order', 'close_position')),
  symbol text not null check (symbol ~ '^[A-Z0-9._-]{3,24}$'),
  side text check (side in ('buy', 'sell')),
  volume numeric(12,4),
  stop_loss numeric(20,10),
  take_profit numeric(20,10),
  position_ticket text,
  idempotency_key text not null check (length(idempotency_key) between 16 and 128),
  status text not null default 'pending'
    check (status in ('pending', 'claimed', 'executed', 'rejected', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '45 seconds'),
  claimed_at timestamptz,
  executed_at timestamptz,
  broker_order_ticket text,
  broker_deal_ticket text,
  result jsonb not null default '{}'::jsonb,
  error_code text,
  error_message text,
  constraint mt5_command_payload_check check (
    (command_type = 'market_order'
      and side is not null
      and volume is not null and volume > 0 and volume <= 0.10
      and stop_loss is not null and stop_loss > 0
      and take_profit is not null and take_profit > 0
      and position_ticket is null)
    or
    (command_type = 'close_position'
      and side is null and volume is null
      and stop_loss is null and take_profit is null
      and position_ticket is not null and length(position_ticket) between 1 and 40)
  ),
  constraint mt5_command_expiry_check check (expires_at > created_at)
);

create unique index if not exists mt5_order_commands_idempotency_uidx
  on public.mt5_order_commands(user_id, idempotency_key);
create index if not exists mt5_order_commands_pending_idx
  on public.mt5_order_commands(status, created_at)
  where status = 'pending';
create index if not exists mt5_order_commands_user_created_idx
  on public.mt5_order_commands(user_id, created_at desc);

alter table public.mt5_order_commands enable row level security;
revoke all on table public.mt5_order_commands from anon, authenticated;
grant all on table public.mt5_order_commands to service_role;

comment on table public.mt5_order_commands is
  'Private demo-only MT5 command queue. Access exclusively through authenticated Edge Functions using service_role; never expose directly to browser clients.';
