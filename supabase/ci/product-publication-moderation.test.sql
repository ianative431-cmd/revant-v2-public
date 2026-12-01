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
