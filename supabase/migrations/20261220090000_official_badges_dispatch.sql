create table public.official_badges (
  shop_id uuid unique references public.shops(id) on delete cascade,
  profile_id uuid unique references public.profiles(id) on delete cascade,
  tier text not null check (tier in ('simple','certified','pro')),
  updated_by uuid not null,
  updated_at timestamptz not null default now(),
  check (num_nonnulls(shop_id,profile_id)=1)
);
alter table public.official_badges enable row level security;
revoke all on public.official_badges from public, anon, authenticated;
grant select, insert, update on public.official_badges to service_role;

create function public.dispatch_delivery(mission uuid, courier uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  person uuid;
  purchase uuid;
begin
  select dr.user_id into person from public.drivers dr
    join public.profiles p on p.id=dr.user_id
    where dr.id=courier and dr.status='active' and not p.is_suspended for share;
  if person is null then return false; end if;
  update public.deliveries d set driver_id=courier,status='assigned',assigned_at=now(),updated_at=now()
    where d.id=mission and d.status='unassigned' and d.driver_id is null and d.requested_at is not null
    and exists(select 1 from public.orders o where o.id=d.order_id and o.status='confirmed'
      and o.buyer_id<>person)
    and not exists(select 1 from public.order_items i join public.shops s on s.id=i.shop_id
      where i.order_id=d.order_id and s.owner_id=person)
    and (d.company_id is null or exists(select 1 from public.drivers dr where dr.id=courier and dr.company_id=d.company_id))
    returning d.order_id into purchase;
  if not found then return false; end if;
  insert into public.notifications(user_id,type,title,body,data)
    select recipient,'delivery'::public.notification_type,'Livreur assigné',
      case when recipient=person then 'Une mission vous attend dans Livraisons.' else 'Un livreur a été assigné à votre commande.' end,
      jsonb_build_object('kind','delivery_assigned','delivery_id',mission,'driver_id',courier)
    from (select person as recipient union select buyer_id from public.orders where id=purchase
      union select s.owner_id from public.order_items i join public.shops s on s.id=i.shop_id where i.order_id=purchase) recipients
    where recipient is not null;
  return true;
end;
$$;
revoke all on function public.dispatch_delivery(uuid,uuid) from public,anon,authenticated;
grant execute on function public.dispatch_delivery(uuid,uuid) to service_role;
