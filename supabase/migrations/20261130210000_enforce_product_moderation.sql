-- Products created by sellers must always enter moderation as pending.
-- Keep owner CRUD access while separating INSERT from UPDATE so RLS can enforce it.

drop policy if exists "owners can manage their products" on public.products;

create policy "owners can view their products"
  on public.products
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.shops s
      where s.id = products.shop_id
        and s.owner_id = (select auth.uid())
    )
  );

create policy "owners can insert pending products"
  on public.products
  for insert
  to authenticated
  with check (
    status = 'pending'::public.product_status
    and exists (
      select 1
      from public.shops s
      where s.id = products.shop_id
        and s.owner_id = (select auth.uid())
    )
  );

create policy "owners can update their products"
  on public.products
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.shops s
      where s.id = products.shop_id
        and s.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.shops s
      where s.id = products.shop_id
        and s.owner_id = (select auth.uid())
    )
  );

create policy "owners can delete their products"
  on public.products
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.shops s
      where s.id = products.shop_id
        and s.owner_id = (select auth.uid())
    )
  );

create or replace function private.guard_product_writes()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_shop_status text;
  v_content_changed boolean := false;
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'active' then
      new.moderation_required := false;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_featured then
      raise exception 'product_field_forbidden' using errcode = '42501';
    end if;
    if new.status is distinct from 'pending'::public.product_status then
      raise exception 'product_status_forbidden' using errcode = '42501';
    end if;
  else
    v_content_changed :=
      new.name is distinct from old.name
      or new.description is distinct from old.description
      or new.base_price is distinct from old.base_price
      or new.category_id is distinct from old.category_id
      or new.product_type is distinct from old.product_type
      or new.size_stock is distinct from old.size_stock
      or new.perfume_volume_ml is distinct from old.perfume_volume_ml;

    if new.is_featured is distinct from old.is_featured then
      raise exception 'product_field_forbidden' using errcode = '42501';
    end if;

    if v_content_changed then
      new.moderation_required := true;
    end if;

    if old.status = 'active' and v_content_changed then
      new.status := 'pending';
    elsif old.status = 'archived' and old.moderation_required and new.status = 'active' then
      new.status := 'pending';
    end if;

    if new.status is distinct from old.status
       and not (
         (old.status = 'active' and new.status = 'archived')
         or (old.status = 'archived' and new.status = 'active' and not old.moderation_required and not v_content_changed)
         or (old.status = 'active' and new.status = 'pending' and v_content_changed)
         or (old.status = 'archived' and new.status = 'pending' and old.moderation_required)
       ) then
      raise exception 'product_status_forbidden' using errcode = '42501';
    end if;
  end if;

  if new.status = 'active'
     and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    select s.status::text into v_shop_status
    from public.shops s
    where s.id = new.shop_id;
    if v_shop_status is distinct from 'active' then
      raise exception 'shop_not_active' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$function$;
