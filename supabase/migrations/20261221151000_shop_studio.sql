-- Only server actions with validated shop, staff or marketing access may use these tables.
begin;
create table public.studio_publications (
 id uuid primary key default gen_random_uuid(),
 shop_id uuid not null references public.shops(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade,
 kind text not null check(kind in ('story','boost')),
 state text not null check(state in ('pending','active','declined','stopped')),
 created_at timestamptz not null default now(),
 ends_at timestamptz,
 reviewed_by uuid,
 constraint valid_publication check(state <> 'active' or ends_at is not null)
);
create index studio_recent on public.studio_publications(shop_id,created_at desc);
create index studio_feed on public.studio_publications(kind,ends_at desc) where state='active';
create unique index studio_pending on public.studio_publications(shop_id,product_id,kind) where state='pending';
create table public.studio_members (
 shop_id uuid not null references public.shops(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 invited_by uuid not null,
 state text not null default 'invited' check(state in ('invited','accepted','declined')),
 created_at timestamptz not null default now(),
 primary key(shop_id,user_id)
);
create index studio_user on public.studio_members(user_id);
create table public.studio_costs (
 shop_id uuid not null references public.shops(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade,
 cost integer not null check(cost between 0 and 1000000000),
 threshold integer not null check(threshold between 0 and 100000),
 primary key(shop_id,product_id)
);
alter table public.studio_publications enable row level security;
alter table public.studio_members enable row level security;
alter table public.studio_costs enable row level security;
revoke all on public.studio_publications,public.studio_members,public.studio_costs from public,anon,authenticated;
grant select,insert,update on public.studio_publications to service_role;
grant select,insert,update,delete on public.studio_members,public.studio_costs to service_role;

create function public.studio_publish(p_actor uuid,p_shop uuid,p_product uuid,p_kind text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 tier text;
begin
 select coalesce(b.tier,case when s.is_pro then 'pro' else 'simple' end) into tier
   from public.shops s left join public.official_badges b on b.shop_id=s.id
   where s.id=p_shop and s.owner_id=p_actor and s.status='active' for update of s;
 if not found or p_kind not in ('story','boost') or (p_kind='boost' and tier<>'pro')
   or not exists(select 1 from public.products p where p.id=p_product and p.shop_id=p_shop
     and p.status='active' and p.stock_quantity>0) then return false; end if;
 if exists(select 1 from public.studio_publications where shop_id=p_shop and product_id=p_product
   and kind=p_kind and (state='pending' or (state='active' and ends_at>now()))) then return false; end if;
 if (select count(*) from public.studio_publications where shop_id=p_shop and kind=p_kind and created_at>now()-interval '24 hours')
  >= (case when p_kind='boost' then 3 else 6 end) then return false; end if;
 insert into public.studio_publications(shop_id,product_id,kind,state,ends_at)
 values(p_shop,p_product,p_kind,case when p_kind='story' then 'active' else 'pending' end,
   case when p_kind='story' then now()+interval '24 hours' end);
 return true;
end;
$$;
revoke all on function public.studio_publish(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.studio_publish(uuid,uuid,uuid,text) to service_role;
commit;
