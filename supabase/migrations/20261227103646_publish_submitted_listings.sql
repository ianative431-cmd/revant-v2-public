-- Seller inserts are still staged as pending while the photos are uploading.
-- The photo write now completes publication in the same transaction.
drop trigger if exists remoderate_product_after_image_change on public.product_images;
drop trigger if exists audit_product_remoderation on public.products;
drop function if exists private.remoderate_product_after_image_change();
drop function if exists private.audit_product_remoderation();

create or replace function private.guard_product_writes()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if current_user not in ('anon','authenticated') then
    if tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'active' then
      new.moderation_required := false;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_featured or new.moderation_required then
      raise exception 'product_field_forbidden' using errcode = '42501';
    end if;
    if new.status is distinct from 'pending'::public.product_status then
      raise exception 'product_status_forbidden' using errcode = '42501';
    end if;
  else
    if new.id is distinct from old.id or new.shop_id is distinct from old.shop_id
       or new.is_featured is distinct from old.is_featured
       or new.moderation_required is distinct from old.moderation_required then
      raise exception 'product_field_forbidden' using errcode = '42501';
    end if;

    if new.status is distinct from old.status and not (
      (old.status = 'active' and new.status = 'archived')
      or (old.status in ('pending','archived') and new.status = 'active')
    ) then
      raise exception 'product_status_forbidden' using errcode = '42501';
    end if;
  end if;

  -- Content edits never reactivate an archived or rejected listing.
  if new.status in ('pending','active') then
    if not exists (
      select 1 from public.shops s
      join public.profiles u on u.id = s.owner_id
      where s.id = new.shop_id and s.owner_id = auth.uid()
        and s.status in ('draft','pending','active') and u.is_suspended is false
    ) then
      raise exception 'seller_unavailable' using errcode = '42501';
    end if;
    if char_length(btrim(coalesce(new.name,''))) not between 2 and 120
       or not coalesce(new.base_price > 0 and new.base_price < 'Infinity'::numeric, false)
       or new.stock_quantity < 0 then
      raise exception 'invalid_listing' using errcode = '23514';
    end if;
    if tg_op = 'UPDATE' and new.status = 'active' and old.status <> 'active' then
      if not exists (
        select 1 from public.product_images i
        where i.product_id = new.id and btrim(i.image_url) <> ''
      ) then
        raise exception 'product_image_required' using errcode = '42501';
      end if;
      new.moderation_required := false;
    end if;
  end if;
  return new;
end;
$function$;

-- Runs as the seller. The product update is subject to the same owner RLS,
-- profile checks and status transitions as a retry from the inventory.
create or replace function private.publish_listing_with_photo()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  update public.products p
     set status = 'active'
   where p.id = new.product_id and p.status = 'pending'
     and exists (
       select 1 from public.shops s join public.profiles u on u.id = s.owner_id
       where s.id = p.shop_id and s.status in ('draft','pending','active')
         and u.is_suspended is false
     );
  return new;
end;
$function$;

revoke all on function private.publish_listing_with_photo() from public, anon, authenticated;
create trigger publish_listing_with_photo
after insert or update of image_url, product_id on public.product_images
for each row when (btrim(new.image_url) <> '')
execute function private.publish_listing_with_photo();

-- Only submitted, complete listings. Do not republish hidden or declined content.
with published as (
  update public.products p
     set status = 'active', moderation_required = false, updated_at = now()
    from public.shops s join public.profiles u on u.id = s.owner_id
   where p.shop_id = s.id and p.status = 'pending'
     and s.status in ('draft','pending','active') and u.is_suspended is false
     and char_length(btrim(p.name)) between 2 and 120
     and p.base_price > 0 and p.base_price < 'Infinity'::numeric and p.stock_quantity >= 0
     and exists (select 1 from public.product_images i where i.product_id = p.id and btrim(i.image_url) <> '')
   returning p.id
)
insert into public.audit_logs(actor_id, action, entity_type, entity_id, description, metadata)
select null, 'update', 'product', id, 'Automatic catalog publication',
       jsonb_build_object('from_status','pending','to_status','active','reason','publish_submitted_listings')
from published;

-- Existing submissions may predate the storefront. Empty shops stay private.
with eligible as materialized (
  select s.id, s.status from public.shops s
  join public.profiles u on u.id = s.owner_id
  where s.status in ('draft','pending') and u.is_suspended is false
    and exists (
      select 1 from public.products p join public.product_images i on i.product_id = p.id
      where p.shop_id = s.id and p.status = 'active' and btrim(i.image_url) <> ''
    )
), opened as (
  update public.shops s set status = 'active', updated_at = now()
  from eligible e where s.id = e.id and s.status = e.status
  returning s.id, e.status as previous
)
insert into public.audit_logs(actor_id, action, entity_type, entity_id, description, metadata)
select null, 'update', 'shop', id, 'Shop opened on first published listing',
       jsonb_build_object('from_status',previous,'to_status','active','reason','first_published_listing')
from opened;

-- Only this private trigger can open a shop on an owner's first publication.
-- No client can use it to set arbitrary shop fields, change roles or undo a ban.
create or replace function private.open_shop_on_listing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  seller uuid := auth.uid();
  shop_owner uuid;
  previous public.shop_status;
begin
  select s.owner_id, s.status into shop_owner, previous
    from public.shops s join public.profiles u on u.id = s.owner_id
   where s.id = new.shop_id and u.is_suspended is false
   for no key update of s;
  if not found or previous not in ('active','draft','pending') then
    raise exception 'seller_unavailable' using errcode = '42501';
  end if;
  if previous = 'active' then return new; end if;
  if seller is distinct from shop_owner and current_setting('role', true) is distinct from 'service_role' then
    raise exception 'shop_owner_required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.product_images i where i.product_id = new.id and btrim(i.image_url) <> ''
  ) then
    raise exception 'product_image_required' using errcode = '42501';
  end if;

  update public.shops set status = 'active', updated_at = now()
  where id = new.shop_id and owner_id = shop_owner and status in ('draft','pending');

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, description, metadata)
  values (seller, 'update', 'shop', new.shop_id, 'Shop opened on first published listing',
    jsonb_build_object('from_status',previous,'to_status','active',
                      'reason','first_published_listing','product_id',new.id));
  return new;
end;
$function$;
revoke all on function private.open_shop_on_listing() from public, anon, authenticated, service_role;
create trigger open_shop_on_listing
after update of status on public.products
for each row when (old.status in ('pending','archived') and new.status = 'active')
execute function private.open_shop_on_listing();

-- A later suspension or closure must also hide already published items.
-- The separate owner SELECT policy continues to expose the seller's inventory.
drop policy if exists "public can view active products" on public.products;
create policy "public can view active products"
on public.products for select to anon, authenticated
using (
  status = 'active' and exists (
    select 1 from public.shops s where s.id = products.shop_id and s.status = 'active'
  )
);
