-- The token is a device credential. Only authenticated server endpoints use this table.
create table public.android_push_tokens (
  token text primary key check (token ~ '^[A-Za-z0-9_:-]{40,512}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index android_push_owner on public.android_push_tokens(user_id);
alter table public.android_push_tokens enable row level security;
revoke all on public.android_push_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.android_push_tokens to service_role;

-- One alert per vendor per order, including multi-line guest orders.
create unique index revant_order_alert_once on public.notifications(user_id,(data->>'order_id'))
where data->>'kind'='marketplace_sale';
create or replace function private.revant_sale_alert() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.notifications (user_id, type, title, body, data)
  select s.owner_id, 'order', 'Nouvelle commande', 'Une demande attend ta confirmation.',
    jsonb_build_object('kind','marketplace_sale','category','orders','order_id',new.order_id,
      'action_url','/compte/boutique/commandes')
  from public.shops s join public.orders o on o.id=new.order_id
  where s.id=new.shop_id and s.owner_id is distinct from o.buyer_id
  on conflict do nothing;
  return new;
exception when others then
  raise warning 'Revant sale notification failed (%)',sqlstate;
  return new;
end;
$$;
revoke all on function private.revant_sale_alert() from public,anon,authenticated;
create trigger revant_sale_alert after insert on public.order_items
for each row execute function private.revant_sale_alert();

-- Never include private message contents or customer details on the lock screen.
create or replace function private.revant_chat_alert() returns trigger
language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
  select case when c.buyer_id=new.sender_id then c.seller_id
              when c.seller_id=new.sender_id then c.buyer_id end
  into recipient from public.conversations c where c.id=new.conversation_id;
  if recipient is null or recipient=new.sender_id then return new; end if;
  insert into public.notifications (user_id,type,title,body,data)
  values (recipient,'message','Nouveau message','Ouvre Revant pour lire la conversation.',
    jsonb_build_object('category','messages','conversation_id',new.conversation_id,
      'action_url','/messages/'||new.conversation_id));
  return new;
exception when others then
  raise warning 'Revant chat notification failed (%)',sqlstate;
  return new;
end;
$$;
revoke all on function private.revant_chat_alert() from public,anon,authenticated;
create trigger revant_chat_alert after insert on public.messages
for each row execute function private.revant_chat_alert();
