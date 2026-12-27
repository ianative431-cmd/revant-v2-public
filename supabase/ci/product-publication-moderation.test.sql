\set ON_ERROR_STOP on

-- One active shop belongs to the seller; the second belongs to another account.
insert into public.shops(id, owner_id, status) values
  ('10000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', 'active'),
  ('10000000-0000-4000-8000-000000000006', '40000000-0000-4000-8000-000000000001', 'active');

set role authenticated;
set request.jwt.claim.sub = '30000000-0000-4000-8000-000000000001';

-- A seller can create a pending product for their own shop.
insert into public.products(id, shop_id, status, name)
values (
  '20000000-0000-4000-8000-000000000005',
  '10000000-0000-4000-8000-000000000005',
  'pending',
  'Annonce en attente'
);

do $$
begin
  if (select status from public.products where id = '20000000-0000-4000-8000-000000000005') <> 'pending' then
    raise exception 'seller product must remain pending after creation';
  end if;

  begin
    insert into public.products(id, shop_id, status, name)
    values (
      '20000000-0000-4000-8000-000000000006',
      '10000000-0000-4000-8000-000000000005',
      'active',
      'Tentative de publication directe'
    );
    raise exception 'seller must not insert an active product directly';
  exception when sqlstate '42501' then null;
  end;

  begin
    insert into public.products(id, shop_id, status, name)
    values (
      '20000000-0000-4000-8000-000000000007',
      '10000000-0000-4000-8000-000000000006',
      'pending',
      'Tentative sur la boutique d’un autre vendeur'
    );
    raise exception 'seller must not insert a product into another seller shop';
  exception when sqlstate '42501' then null;
  end;
end;
$$;

reset role;

-- Upgrade the old staging model using realistic seller and visitor permissions.
reset request.jwt.claim.sub;
create table public.profiles(id uuid primary key, is_suspended boolean not null default false);
alter table public.profiles enable row level security;
create policy self_profile on public.profiles for select to authenticated using (id = auth.uid());
grant select on public.profiles to authenticated;
insert into public.profiles(id)
select distinct owner_id from public.shops;

alter table public.products add column stock_quantity integer not null default 1;
alter table public.products add column updated_at timestamptz default now();
alter table public.shops add column updated_at timestamptz default now();
alter table public.product_images enable row level security;
create policy owner_photos on public.product_images for all to authenticated using (
  exists (select 1 from public.products p join public.shops s on s.id = p.shop_id
          where p.id = product_id and s.owner_id = auth.uid())
);
grant select on public.products, public.product_images to anon;
grant select on public.shops to anon;
create policy public_shops on public.shops for select to anon, authenticated using (status = 'active');
create policy "public can view active products" on public.products for select to anon, authenticated using (status = 'active');
create policy public_photos on public.product_images for select to anon, authenticated using (
  exists (select 1 from public.products p where p.id = product_id and p.status = 'active')
);

insert into public.shops(id, status) values
 ('11000000-0000-4000-8000-000000000001', 'draft'),
 ('11000000-0000-4000-8000-000000000002', 'pending'),
 ('11000000-0000-4000-8000-000000000003', 'suspended'),
 ('11000000-0000-4000-8000-000000000004', 'closed'),
 ('11000000-0000-4000-8000-000000000005', 'draft'),
 ('11000000-0000-4000-8000-000000000006', 'draft');
insert into public.products(id, shop_id, name, base_price, status, moderation_required) values
 ('21000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000001','Old listing',500,'pending',true),
 ('21000000-0000-4000-8000-000000000002', '11000000-0000-4000-8000-000000000002','Rejected',500,'rejected',false),
 ('21000000-0000-4000-8000-000000000003', '11000000-0000-4000-8000-000000000003','Suspended',500,'pending',false),
 ('21000000-0000-4000-8000-000000000004', '11000000-0000-4000-8000-000000000004','Closed',500,'pending',false),
 ('21000000-0000-4000-8000-000000000005', '11000000-0000-4000-8000-000000000002','Archived',500,'archived',false),
 ('21000000-0000-4000-8000-000000000006', '11000000-0000-4000-8000-000000000001','Draft',500,'draft',false);
insert into public.product_images(product_id,image_url)
select id, 'https://example.test/old.jpg' from public.products where id::text like '21000000-%';

\ir ../migrations/20261227103646_publish_submitted_listings.sql

do $$
begin
  if not exists(select 1 from public.products where name = 'Old listing' and status = 'active' and not moderation_required)
     or (select count(*) from public.products where id::text like '21000000-%' and status = 'active') <> 1 then
    raise exception 'incorrect backfill';
  end if;
  if not exists(select 1 from public.shops where id = '11000000-0000-4000-8000-000000000001' and status = 'active')
    or not exists(select 1 from public.shops where id = '11000000-0000-4000-8000-000000000002' and status = 'pending')
    or exists(select 1 from public.shops where id in ('11000000-0000-4000-8000-000000000003','11000000-0000-4000-8000-000000000004') and status = 'active') then
    raise exception 'only shops with live listings should open';
  end if;
  if has_function_privilege('authenticated','private.open_shop_on_listing()','execute')
    or has_function_privilege('anon','private.open_shop_on_listing()','execute') then
    raise exception 'the shop trigger must not be callable by clients';
  end if;
end $$;

set role authenticated;
set request.jwt.claim.sub = '30000000-0000-4000-8000-000000000001';
insert into public.products(id,shop_id,status,name,base_price)
values ('21000000-0000-4000-8000-000000000007','11000000-0000-4000-8000-000000000002','pending','New listing',1500),
       ('21000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000005','pending','Active shop',2100),
       ('21000000-0000-4000-8000-000000000009','11000000-0000-4000-8000-000000000005','pending','First listing',3200);
do $$
begin
  begin
    update public.products set status = 'active' where name = 'New listing';
    raise exception 'incomplete submission went live';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.products set status = 'active' where name = 'Rejected';
    raise exception 'rejected listing went live';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.products set status = 'active' where name = 'Suspended';
    raise exception 'suspension ignored';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.products set is_featured = true where name = 'New listing';
    raise exception 'seller may not self-promote';
  exception when insufficient_privilege then null;
  end;
end $$;

insert into public.product_images(product_id,image_url) values
 ('21000000-0000-4000-8000-000000000007','https://example.test/one.jpg'),
 ('21000000-0000-4000-8000-000000000007','https://example.test/two.jpg'),
 ('21000000-0000-4000-8000-000000000008','https://example.test/three.jpg'),
 ('21000000-0000-4000-8000-000000000009','https://example.test/four.jpg');
do $$
begin
  if (select count(*) from public.shops where id in ('11000000-0000-4000-8000-000000000002','11000000-0000-4000-8000-000000000005') and status = 'active') <> 2
     or not exists (select 1 from public.shops where id = '11000000-0000-4000-8000-000000000006' and status = 'draft')
     or (select count(*) from public.audit_logs where metadata->>'reason' = 'first_published_listing' and entity_id::text like '11000000-%') <> 3 then
    raise exception 'store opening must be scoped, automatic and audited exactly once';
  end if;
end $$;
update public.products set base_price = 1750 where name = 'New listing';
update public.product_images set image_url = 'https://example.test/cover.jpg'
  where image_url = 'https://example.test/one.jpg';
delete from public.product_images where image_url = 'https://example.test/two.jpg';
update public.products set status = 'archived' where name = 'Active shop';
update public.products set base_price = 2200 where name = 'Active shop';
update public.product_images set sort_order = 1 where product_id = '21000000-0000-4000-8000-000000000008';
do $$
begin
  if not exists(select 1 from public.products where name = 'Active shop' and status = 'archived') then
    raise exception 'hidden listing published by an edit';
  end if;
end $$;
update public.products set status = 'active' where name = 'Active shop';

set request.jwt.claim.sub = '40000000-0000-4000-8000-000000000001';
do $$
begin
  update public.products set name = 'Changed' where name = 'New listing';
  if found then raise exception 'another seller modified listing'; end if;
  begin
    insert into public.product_images(product_id,image_url)
    values ('21000000-0000-4000-8000-000000000007','https://example.test/wrong.jpg');
    raise exception 'another seller added a photo';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
reset request.jwt.claim.sub;
set role anon;
do $$
begin
  if (select count(*) from public.products where id::text like '21000000-%') <> 4
    or not exists (select 1 from public.products p join public.product_images i on p.id = i.product_id
       where p.name = 'New listing' and p.base_price = 1750 and p.status = 'active' and not p.moderation_required
       and i.image_url = 'https://example.test/cover.jpg') then
    raise exception 'public catalog should contain all submitted listings with their edits';
  end if;
end $$;
reset role;

-- Suspending a shop takes its existing items and photos off the public feed.
update public.shops set status = 'suspended' where id = '11000000-0000-4000-8000-000000000002';
set role anon;
do $$
begin
  if exists(select 1 from public.products where name = 'New listing')
     or exists(select 1 from public.product_images where image_url = 'https://example.test/cover.jpg') then
    raise exception 'a suspended shop is still visible';
  end if;
end $$;
reset role;

update public.profiles set is_suspended = true where id = '30000000-0000-4000-8000-000000000001';
set role authenticated;
set request.jwt.claim.sub = '30000000-0000-4000-8000-000000000001';
do $$
begin
  begin
    insert into public.products(id, shop_id, status, name, base_price)
    values ('21000000-0000-4000-8000-000000000010','11000000-0000-4000-8000-000000000006','pending','Blocked',900);
    raise exception 'a suspended seller can submit';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
