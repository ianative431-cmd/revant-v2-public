-- Read-only, permission-checked analytics snapshot for the admin console.
-- Aggregate metrics in PostgreSQL; only limited catalog labels are returned, never personal contact or identity fields.
create or replace function public.admin_analytics_snapshot(
  p_from timestamptz,
  p_to timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_duration interval;
  v_previous_from timestamptz;
  v_result jsonb;
begin
  if not public.current_user_has_permission('users.view')
     or not public.has_role('super_admin'::public.user_role) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_from is null or p_to is null or p_to <= p_from then
    raise exception 'invalid analytics period' using errcode = '22023';
  end if;

  v_duration := p_to - p_from;
  if v_duration > interval '366 days' then
    raise exception 'analytics period cannot exceed 366 days' using errcode = '22023';
  end if;
  v_previous_from := p_from - v_duration;

  select jsonb_build_object(
    'generatedAt', now(),
    'period', jsonb_build_object('from', p_from, 'to', p_to - interval '1 second'),
    'kpis', jsonb_build_object(
      'usersTotal', (select count(*) from public.profiles),
      'usersPeriod', (select count(*) from public.profiles where created_at >= p_from and created_at < p_to),
      'usersPrevious', (select count(*) from public.profiles where created_at >= v_previous_from and created_at < p_from),
      'suspendedUsers', (select count(*) from public.profiles where is_suspended is true),
      'shopsTotal', (select count(*) from public.shops),
      'activeShops', (select count(*) from public.shops where status::text = 'active'),
      'shopsPeriod', (select count(*) from public.shops where created_at >= p_from and created_at < p_to),
      'shopsPrevious', (select count(*) from public.shops where created_at >= v_previous_from and created_at < p_from),
      'productsTotal', (select count(*) from public.products),
      'activeProducts', (select count(*) from public.products where status::text = 'active'),
      'productsPeriod', (select count(*) from public.products where created_at >= p_from and created_at < p_to),
      'productsPrevious', (select count(*) from public.products where created_at >= v_previous_from and created_at < p_from),
      'ordersTotal', (select count(*) from public.orders),
      'ordersPeriod', (select count(*) from public.orders where created_at >= p_from and created_at < p_to),
      'ordersPrevious', (select count(*) from public.orders where created_at >= v_previous_from and created_at < p_from),
      'paidPaymentsPeriod', (select count(*) from public.payments where status::text = 'paid' and paid_at >= p_from and paid_at < p_to),
      'paidPaymentsPrevious', (select count(*) from public.payments where status::text = 'paid' and paid_at >= v_previous_from and paid_at < p_from),
      'reviewsTotal', (select count(*) from public.reviews),
      'averageRating', (select round(avg(rating)::numeric, 2) from public.reviews where is_published is true),
      'referralsTotal', (select count(*) from public.referrals),
      'referralsRewarded', (select count(*) from public.referrals where rewarded_at is not null)
    ),
    'paymentsByCurrency', coalesce((
      select jsonb_agg(jsonb_build_object(
        'currency', currency,
        'count', payment_count,
        'amount', amount
      ) order by amount desc)
      from (
        select trim(currency) as currency, count(*) as payment_count, sum(amount)::numeric(20,2) as amount
        from public.payments
        where status::text = 'paid' and paid_at >= p_from and paid_at < p_to
        group by trim(currency)
      ) paid
    ), '[]'::jsonb),
    'trend', coalesce((
      select jsonb_agg(jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'users', coalesce(u.value, 0),
        'shops', coalesce(s.value, 0),
        'products', coalesce(pr.value, 0),
        'orders', coalesce(o.value, 0),
        'payments', coalesce(pm.value, 0)
      ) order by d.day)
      from generate_series(date_trunc('day', p_from), date_trunc('day', p_to - interval '1 second'), interval '1 day') as d(day)
      left join (
        select date_trunc('day', created_at) as day, count(*) as value
        from public.profiles where created_at >= p_from and created_at < p_to group by 1
      ) u on u.day = d.day
      left join (
        select date_trunc('day', created_at) as day, count(*) as value
        from public.shops where created_at >= p_from and created_at < p_to group by 1
      ) s on s.day = d.day
      left join (
        select date_trunc('day', created_at) as day, count(*) as value
        from public.products where created_at >= p_from and created_at < p_to group by 1
      ) pr on pr.day = d.day
      left join (
        select date_trunc('day', created_at) as day, count(*) as value
        from public.orders where created_at >= p_from and created_at < p_to group by 1
      ) o on o.day = d.day
      left join (
        select date_trunc('day', paid_at) as day, count(*) as value
        from public.payments where status::text = 'paid' and paid_at >= p_from and paid_at < p_to group by 1
      ) pm on pm.day = d.day
    ), '[]'::jsonb),
    'statuses', jsonb_build_object(
      'shops', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'count', n) order by n desc) from (select status::text as status, count(*) as n from public.shops group by status) x), '[]'::jsonb),
      'products', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'count', n) order by n desc) from (select status::text as status, count(*) as n from public.products group by status) x), '[]'::jsonb),
      'orders', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'count', n) order by n desc) from (select status::text as status, count(*) as n from public.orders group by status) x), '[]'::jsonb),
      'payments', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'count', n) order by n desc) from (select status::text as status, count(*) as n from public.payments group by status) x), '[]'::jsonb),
      'deliveries', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'count', n) order by n desc) from (select status::text as status, count(*) as n from public.deliveries group by status) x), '[]'::jsonb),
      'disputes', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'count', n) order by n desc) from (select status::text as status, count(*) as n from public.disputes group by status) x), '[]'::jsonb),
      'support', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'count', n) order by n desc) from (select status, count(*) as n from public.support_tickets group by status) x), '[]'::jsonb)
    ),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('name', name, 'total', total, 'active', active) order by total desc)
      from (
        select coalesce(c.name, 'Sans catégorie') as name,
          count(*) as total,
          count(*) filter (where p.status::text = 'active') as active
        from public.products p
        left join public.categories c on c.id = p.category_id
        group by coalesce(c.name, 'Sans catégorie')
        order by count(*) desc
        limit 12
      ) x
    ), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'status', status, 'price', price,
        'currency', currency, 'stock', stock, 'category', category, 'shop', shop
      ) order by created_at desc)
      from (
        select p.id, p.name, p.status::text as status, p.base_price as price,
          trim(p.currency) as currency, p.stock_quantity as stock,
          coalesce(c.name, 'Sans catégorie') as category,
          coalesce(s.name, 'Boutique inconnue') as shop,
          p.created_at
        from public.products p
        left join public.categories c on c.id = p.category_id
        left join public.shops s on s.id = p.shop_id
        order by p.created_at desc
        limit 12
      ) latest_products
    ), '[]'::jsonb),
    'shops', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'status', status,
        'products', products, 'orderItems', order_items,
        'city', city, 'country', country_code
      ) order by products desc, order_items desc)
      from (
        select s.id, s.name, s.status::text as status, s.city, s.country_code,
          count(distinct p.id) as products,
          (select count(*) from public.order_items oi
           where oi.shop_id = s.id and oi.created_at >= p_from and oi.created_at < p_to) as order_items
        from public.shops s
        left join public.products p on p.shop_id = s.id
        group by s.id, s.name, s.status, s.city, s.country_code
        order by count(distinct p.id) desc
        limit 12
      ) x
    ), '[]'::jsonb),
    'countries', coalesce((
      select jsonb_agg(jsonb_build_object('code', code, 'profiles', profiles, 'shops', shops, 'total', total) order by total desc)
      from (
        select code,
          count(*) filter (where source = 'profile') as profiles,
          count(*) filter (where source = 'shop') as shops,
          count(*) as total
        from (
          select upper(trim(country_code)) as code, 'profile' as source
          from public.profiles where nullif(trim(country_code), '') is not null and created_at >= p_from and created_at < p_to
          union all
          select upper(trim(country_code)) as code, 'shop' as source
          from public.shops where nullif(trim(country_code), '') is not null and created_at >= p_from and created_at < p_to
        ) geo
        group by code order by count(*) desc limit 15
      ) x
    ), '[]'::jsonb),
    'cities', coalesce((
      select jsonb_agg(jsonb_build_object('city', city, 'profiles', profiles, 'shops', shops, 'total', total) order by total desc)
      from (
        select city,
          count(*) filter (where source = 'profile') as profiles,
          count(*) filter (where source = 'shop') as shops,
          count(*) as total
        from (
          select initcap(trim(city)) as city, 'profile' as source
          from public.profiles where nullif(trim(city), '') is not null and created_at >= p_from and created_at < p_to
          union all
          select initcap(trim(city)) as city, 'shop' as source
          from public.shops where nullif(trim(city), '') is not null and created_at >= p_from and created_at < p_to
        ) geo
        group by city order by count(*) desc limit 20
      ) x
    ), '[]'::jsonb),
    'activity', coalesce((
      select jsonb_agg(jsonb_build_object(
        'action', action, 'entity', entity_type,
        'createdAt', created_at
      ) order by created_at desc)
      from (
        select action::text as action, entity_type, created_at
        from public.audit_logs
        where created_at >= p_from and created_at < p_to
        order by created_at desc
        limit 10
      ) recent
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.admin_analytics_snapshot(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_analytics_snapshot(timestamptz, timestamptz) to authenticated;
