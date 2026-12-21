-- A delivery price proposal is distinct from payment. No payment, stock or ledger state is changed.
begin;
create table public.delivery_terms (
  order_id uuid primary key references public.orders(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  fee integer not null check (fee between 0 and 10000000),
  subtotal bigint not null check (subtotal > 0),
  revision uuid not null default gen_random_uuid(),
  state text not null check (state in ('proposed','declined','accepted')),
  updated_at timestamptz not null default now()
);
create index delivery_terms_shop on public.delivery_terms(shop_id);
create index delivery_terms_buyer on public.delivery_terms(buyer_id);
alter table public.delivery_terms enable row level security;
revoke all on public.delivery_terms from public,anon,authenticated;
grant select,insert,update on public.delivery_terms to service_role;

create function public.respond_delivery_terms(
 p_order uuid, p_actor uuid, p_action text, p_revision uuid, p_fee integer
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
 o public.orders%rowtype;
 previous public.delivery_terms%rowtype;
 vendor uuid;
 shop uuid;
 recipient uuid;
 destination text;
 msg text;
begin
 select * into o from public.orders where id=p_order for update;
 if not found or o.buyer_id is null or o.status is distinct from 'confirmed'
   or o.cancelled_at is not null or o.delivered_at is not null
   or trim(o.currency) is distinct from 'XOF' or o.subtotal <= 0
   or o.delivery_fee <> 0 or o.total_amount <> o.subtotal
   or exists(select 1 from public.payments where order_id=p_order and status not in ('failed','cancelled'))
   or exists(select 1 from public.disputes where order_id=p_order)
   or exists(select 1 from public.deliveries where order_id=p_order and not (status='unassigned' and requested_at is null))
 then return false; end if;
 select s.id,s.owner_id into shop,vendor from public.order_items i join public.shops s on s.id=i.shop_id
   where i.order_id=p_order and s.status='active' limit 1 for share of s;
 if shop is null or vendor is null or vendor=o.buyer_id or p_actor is null or
   exists(select 1 from public.order_items where order_id=p_order and shop_id is distinct from shop)
 then return false; end if;
 select * into previous from public.delivery_terms where order_id=p_order;
 if previous.state='accepted' or previous.revision is distinct from p_revision then return false; end if;
 if p_action='offer' and vendor=p_actor and p_fee between 0 and 10000000 then
   if previous.state='proposed' then return false; end if;
   insert into public.delivery_terms(order_id, shop_id,buyer_id,fee,subtotal,state)
   values(p_order,shop,o.buyer_id,p_fee,o.subtotal,'proposed')
   on conflict(order_id) do update set fee=excluded.fee,subtotal=excluded.subtotal,
    shop_id=excluded.shop_id,buyer_id=excluded.buyer_id,state='proposed',revision=gen_random_uuid(),updated_at=now();
   recipient:=o.buyer_id;
   msg:='Vérifie les frais de livraison et le montant à régler à la remise.';
   destination:='/compte/commandes/'||p_order||'#paiement';
 elsif p_action in ('accept','decline') and o.buyer_id=p_actor and previous.state='proposed'
   and previous.shop_id=shop and previous.buyer_id=p_actor and previous.subtotal=o.subtotal then
   if p_action='accept' then
     update public.orders set delivery_fee=previous.fee,total_amount=o.subtotal+previous.fee,updated_at=now()
       where id=p_order;
     msg:='Le client accepte le montant à régler à la livraison.';
   else
     msg:='Le client demande une nouvelle proposition de livraison.';
   end if;
   update public.delivery_terms set state=case when p_action='accept' then 'accepted' else 'declined' end,
    updated_at=now(),revision=gen_random_uuid() where order_id=p_order;
   recipient:=vendor;
   destination:='/compte/boutique/commandes#commande-'||p_order;
 else return false; end if;
 insert into public.notifications(user_id,type,title,body,data)
 values(recipient,'order','Livraison · Revant',msg,
   jsonb_build_object('kind','delivery_terms','category','orders','order_id',p_order,'action_url',destination));
 return true;
end;
$$;
revoke all on function public.respond_delivery_terms(uuid,uuid,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.respond_delivery_terms(uuid,uuid,text,uuid,integer) to service_role;
-- Preserve the existing guest workflow. Once an offer exists, wait for the buyer.
create function private.require_agreed_delivery_terms() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.requested_at is not null and (tg_op='INSERT' or old.requested_at is null) then
   perform 1 from public.orders where id=new.order_id for update;
   if exists(select 1 from public.delivery_terms where order_id=new.order_id and state<>'accepted') then
     raise exception 'delivery_price_not_agreed';
   end if;
 end if;
 return new;
end;
$$;
revoke all on function private.require_agreed_delivery_terms() from public,anon,authenticated;
create trigger require_agreed_delivery_terms before insert or update of requested_at on public.deliveries
for each row execute function private.require_agreed_delivery_terms();
commit;
