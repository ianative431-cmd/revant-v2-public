-- Isolated provider sandboxes. No triggers, writes or balance updates on the live payment path.
begin;
create table public.revant_pay_sandbox (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  order_id uuid not null references public.orders(id) on delete cascade,
  buyer_id uuid not null,
  amount bigint not null check (amount between 50 and 9007199254740991),
  delivery_fee bigint not null check (delivery_fee > 0 and delivery_fee < amount),
  provider text not null check (provider in ('ipay','geniuspay')),
  scenario text not null check (scenario in ('success', 'declined', 'insufficient', 'delayed')),
  status text not null default 'pending' check (status in ('pending','paid','failed','cancelled','refunded')),
  provider_reference text,
  unique(provider, provider_reference),
  created_at timestamptz not null default now(),
  checked_at timestamptz,
  check (status = 'pending' or provider_reference is not null)
);
create unique index revant_pay_one_open_trial on public.revant_pay_sandbox(order_id, provider)
  where status in ('pending','paid','refunded');
create index revant_pay_trials_by_order on public.revant_pay_sandbox(order_id, provider, created_at desc);
create index revant_pay_check_queue on public.revant_pay_sandbox(checked_at nulls first, created_at)
  where status = 'pending';

alter table public.revant_pay_sandbox enable row level security;
revoke all on public.revant_pay_sandbox from public, anon, authenticated, service_role;
grant select, insert, update(status, provider_reference, checked_at) on public.revant_pay_sandbox to service_role;

-- Insert before contacting a provider. Only the caller that got a new row may send the POST.
create function public.reserve_revant_pay_sandbox(
  p_order_id uuid, p_buyer_id uuid, p_request_id uuid,
  p_expected_amount bigint, p_expected_fee bigint, p_scenario text, p_provider text
) returns setof public.revant_pay_sandbox
language plpgsql security invoker set search_path = ''
as $$
declare
  o public.orders%rowtype;
begin
  select * into o from public.orders
    where id = p_order_id and buyer_id = p_buyer_id for update;
  if not found or o.status is distinct from 'confirmed' or o.confirmed_at is null
    or o.cancelled_at is not null or o.delivered_at is not null
    or trim(o.currency) is distinct from 'XOF'
    or o.total_amount is distinct from p_expected_amount
    or o.delivery_fee is distinct from p_expected_fee or o.delivery_fee <= 0
    or o.total_amount is distinct from o.subtotal + o.delivery_fee
    or o.total_amount not between 50 and 9007199254740991 or o.subtotal <= 0
    or exists (select 1 from public.disputes where order_id = o.id)
    or exists (select 1 from public.payments where order_id = o.id and status not in ('failed','cancelled'))
  then
    raise exception 'Order is not eligible for a sandbox trial' using errcode = '22023';
  end if;

  return query
    insert into public.revant_pay_sandbox(request_id, order_id, buyer_id, amount, delivery_fee, scenario, provider)
    values (p_request_id, o.id, o.buyer_id, o.total_amount, o.delivery_fee, p_scenario, p_provider)
    on conflict do nothing returning *;
end;
$$;
revoke all on function public.reserve_revant_pay_sandbox(uuid,uuid,uuid,bigint,bigint,text,text)
  from public, anon, authenticated;
grant execute on function public.reserve_revant_pay_sandbox(uuid,uuid,uuid,bigint,bigint,text,text)
  to service_role;
commit;
