create table public.nexus_daily_product_events (
  day date not null default (timezone('UTC', now())::date),
  product_id uuid not null references public.products(id) on delete cascade,
  event_type text not null check (event_type in ('product_impression','product_click','product_view','favorite_add','cart_add','cart_remove','checkout_start')),
  event_count bigint not null default 0 check (event_count >= 0),
  primary key (day, product_id, event_type)
);
alter table public.nexus_daily_product_events enable row level security;
revoke all on table public.nexus_daily_product_events from public, anon, authenticated;
grant select, insert, update on table public.nexus_daily_product_events to service_role;
create function public.nexus_record_product_event(p_product_id uuid, p_event_type text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_event_type is null or p_event_type not in ('product_impression','product_click','product_view','favorite_add','cart_add','cart_remove','checkout_start') then return false; end if;
  if not exists (select 1 from public.products where id=p_product_id and status='active') then return false; end if;
  insert into public.nexus_daily_product_events(day,product_id,event_type,event_count)
  values (timezone('UTC',now())::date,p_product_id,p_event_type,1)
  on conflict (day,product_id,event_type) do update set event_count=public.nexus_daily_product_events.event_count+1;
  return true;
end;
$$;
revoke all on function public.nexus_record_product_event(uuid,text) from public, anon, authenticated;
grant execute on function public.nexus_record_product_event(uuid,text) to service_role;
create function public.nexus_event_totals(p_days integer default 30)
returns table(event_type text, total bigint) language sql stable security invoker set search_path = '' as $$
  select e.event_type, sum(e.event_count)::bigint from public.nexus_daily_product_events e
  where e.day >= timezone('UTC',now())::date - (greatest(1,least(coalesce(p_days,30),90))-1)
  group by e.event_type;
$$;
revoke all on function public.nexus_event_totals(integer) from public, anon, authenticated;
grant execute on function public.nexus_event_totals(integer) to service_role;
