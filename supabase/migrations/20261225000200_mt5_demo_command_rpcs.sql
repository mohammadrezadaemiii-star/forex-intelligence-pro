-- Atomic claim and acknowledgement routines for the private demo command queue.
-- Invoker security is intentional: only service_role has table access and EXECUTE.
create or replace function public.claim_mt5_demo_commands(p_limit integer default 3)
returns setof public.mt5_order_commands
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.mt5_order_commands
     set status = 'expired',
         error_code = 'COMMAND_EXPIRED',
         error_message = 'Command expired before the terminal claimed it'
   where status = 'pending' and expires_at <= now();

  return query
  with picked as (
    select id
      from public.mt5_order_commands
     where status = 'pending' and expires_at > now()
       and user_id = 'a53c24d3-1759-4de6-816d-8eef6e04b141'::uuid
       and account_login = '53352047' and server = 'Alpari-MT5-Demo'
     order by created_at
     limit greatest(1, least(coalesce(p_limit, 1), 3))
     for update skip locked
  )
  update public.mt5_order_commands c
     set status = 'claimed', claimed_at = now()
    from picked where c.id = picked.id
  returning c.*;
end;
$$;

create or replace function public.ack_mt5_demo_command(
  p_id uuid, p_status text, p_order_ticket text default null,
  p_deal_ticket text default null, p_result jsonb default '{}'::jsonb,
  p_error_code text default null, p_error_message text default null
)
returns boolean language plpgsql security invoker set search_path = public
as $$
declare changed integer;
begin
  if p_status not in ('executed', 'rejected') then
    raise exception 'Invalid acknowledgement status';
  end if;
  update public.mt5_order_commands
     set status = p_status, executed_at = now(),
         broker_order_ticket = nullif(left(coalesce(p_order_ticket, ''), 40), ''),
         broker_deal_ticket = nullif(left(coalesce(p_deal_ticket, ''), 40), ''),
         result = coalesce(p_result, '{}'::jsonb),
         error_code = nullif(left(coalesce(p_error_code, ''), 80), ''),
         error_message = nullif(left(coalesce(p_error_message, ''), 240), '')
   where id = p_id and status = 'claimed'
     and user_id = 'a53c24d3-1759-4de6-816d-8eef6e04b141'::uuid
     and account_login = '53352047' and server = 'Alpari-MT5-Demo';
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;

revoke all on function public.claim_mt5_demo_commands(integer) from public, anon, authenticated;
revoke all on function public.ack_mt5_demo_command(uuid, text, text, text, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.claim_mt5_demo_commands(integer) to service_role;
grant execute on function public.ack_mt5_demo_command(uuid, text, text, text, jsonb, text, text) to service_role;
