-- Multi-user accounts and subscription foundation.
-- Applied to Supabase project jpapaabbgfbocivqaryl on 2026-12-17.
-- Additive schema changes only; existing trade and signal rows are preserved.

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.user_profiles enable row level security;
drop policy if exists "Users read own profile" on public.user_profiles;
create policy "Users read own profile" on public.user_profiles for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users insert own profile" on public.user_profiles;
create policy "Users insert own profile" on public.user_profiles for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users update own profile" on public.user_profiles;
create policy "Users update own profile" on public.user_profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.subscription_plans (
  code text primary key,
  name text not null,
  description text not null default '',
  price_irr bigint not null default 0 check (price_irr >= 0),
  price_usd numeric(12,2) not null default 0 check (price_usd >= 0),
  interval_days integer not null default 30 check (interval_days > 0),
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.subscription_plans enable row level security;
drop policy if exists "Active plans are public" on public.subscription_plans;
create policy "Active plans are public" on public.subscription_plans for select to anon, authenticated using (is_active = true);
insert into public.subscription_plans(code,name,description,price_irr,price_usd,interval_days,features)
values
('free','رایگان','امکانات پایه و آموزش',0,0,30,'["بازارهای منتخب","نمودار پایه","آموزش مقدماتی","ماشین‌حساب پایه"]'::jsonb),
('pro','حرفه‌ای','تحلیل کامل و ابزارهای پیشرفته',0,0,30,'["تحلیل چندتایم‌فریمی","سطوح ورود و خروج","مدیریت ریسک پیشرفته","هشدارها","آموزش کامل"]'::jsonb),
('elite','پیشرفته','ابزارهای پژوهش و تحلیل پیشرفته',0,0,30,'["اسکنر پیشرفته","بک‌تست پیشرفته","دفتر عملکرد سیگنال","تحلیل هوشمند AI","گزارش‌های پیشرفته"]'::jsonb)
on conflict (code) do nothing;

create table if not exists public.user_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_code text not null references public.subscription_plans(code),
  status text not null default 'pending' check (status in ('pending','active','past_due','cancelled','expired')),
  starts_at timestamptz,
  ends_at timestamptz,
  provider text,
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists user_subscriptions_user_status_idx on public.user_subscriptions(user_id,status,ends_at desc);
alter table public.user_subscriptions enable row level security;
drop policy if exists "Users read own subscriptions" on public.user_subscriptions;
create policy "Users read own subscriptions" on public.user_subscriptions for select to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_code text not null references public.subscription_plans(code),
  amount bigint not null check (amount > 0),
  currency text not null check (currency in ('IRR','IRT','USD','EUR')),
  provider text not null,
  status text not null default 'created' check (status in ('created','pending','paid','failed','cancelled','refunded')),
  provider_ref text,
  idempotency_key text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);
create index if not exists payment_orders_user_created_idx on public.payment_orders(user_id,created_at desc);
alter table public.payment_orders enable row level security;
drop policy if exists "Users read own payment orders" on public.payment_orders;
create policy "Users read own payment orders" on public.payment_orders for select to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.payment_events (
  id bigint generated always as identity primary key,
  order_id uuid references public.payment_orders(id) on delete set null,
  provider text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now()
);
alter table public.payment_events enable row level security;
revoke all on public.payment_events from anon, authenticated;
drop policy if exists "No client access to payment events" on public.payment_events;
create policy "No client access to payment events" on public.payment_events for all to anon, authenticated using (false) with check (false);

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
drop trigger if exists on_fip_auth_user_created on auth.users;
drop function if exists public.handle_new_fip_user();
create or replace function private.handle_new_fip_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_profiles(user_id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name',''))
  on conflict (user_id) do nothing;
  insert into public.user_subscriptions(user_id, plan_code, status, starts_at, ends_at, provider)
  values (new.id, 'free', 'active', now(), null, 'system')
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_fip_user() from public, anon, authenticated;
create trigger on_fip_auth_user_created after insert on auth.users
for each row execute function private.handle_new_fip_user();

-- Keep the existing per-user auth.uid() policies and remove the old owner-only
-- restrictive gates so each signed-in customer can access only their own rows.
drop policy if exists owner_email_gate on public.paper_trades;
drop policy if exists owner_email_gate on public.signal_journal;

-- Explicit Data API grants: grants and RLS are separate security layers.
revoke all on table public.user_profiles, public.subscription_plans, public.user_subscriptions, public.payment_orders, public.payment_events from anon, authenticated;
grant select on table public.subscription_plans to anon, authenticated;
grant select, insert, update on table public.user_profiles to authenticated;
grant select on table public.user_subscriptions to authenticated;
grant select on table public.payment_orders to authenticated;

-- Backfill the default free plan for accounts that existed before this migration.
insert into public.user_profiles(user_id, display_name)
select u.id, coalesce(u.raw_user_meta_data->>'name','')
from auth.users u
on conflict (user_id) do nothing;
insert into public.user_subscriptions(user_id, plan_code, status, starts_at, ends_at, provider)
select u.id, 'free', 'active', now(), null, 'system'
from auth.users u
where not exists (select 1 from public.user_subscriptions s where s.user_id = u.id);

-- Index foreign keys used by subscription and payment lookups.
create index if not exists payment_events_order_id_idx on public.payment_events(order_id);
create index if not exists payment_orders_plan_code_idx on public.payment_orders(plan_code);
create index if not exists user_subscriptions_plan_code_idx on public.user_subscriptions(plan_code);
