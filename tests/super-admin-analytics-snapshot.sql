-- Isolated PostgreSQL 17 integration test for the Super Admin analytics RPC.
-- The workflow creates a disposable database; this file never targets production.

DO $roles$
BEGIN
  CREATE ROLE anon NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END
$roles$;
DO $roles$
BEGIN
  CREATE ROLE authenticated NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END
$roles$;

CREATE TYPE public.user_role AS ENUM ('super_admin', 'admin');

CREATE OR REPLACE FUNCTION public.has_role(required_role public.user_role)
RETURNS boolean
LANGUAGE sql
STABLE
AS $fn$
  SELECT coalesce(current_setting('app.analytics_role', true), '') = required_role::text;
$fn$;

CREATE OR REPLACE FUNCTION public.current_user_has_permission(p_permission_key text)
RETURNS boolean
LANGUAGE sql
STABLE
AS $fn$
  SELECT coalesce(current_setting('app.analytics_permission', true), 'false') = 'true';
$fn$;

CREATE TABLE public.profiles (
  id uuid primary key,
  created_at timestamptz not null,
  is_suspended boolean not null default false,
  country_code text,
  city text
);
CREATE TABLE public.shops (
  id uuid primary key,
  name text not null,
  status text not null,
  created_at timestamptz not null,
  city text,
  country_code text
);
CREATE TABLE public.categories (id uuid primary key, name text not null);
CREATE TABLE public.products (
  id uuid primary key,
  name text not null,
  status text not null,
  created_at timestamptz not null,
  category_id uuid,
  shop_id uuid,
  base_price numeric(20,2),
  currency text,
  stock_quantity integer
);
CREATE TABLE public.orders (id uuid primary key, status text not null, created_at timestamptz not null);
CREATE TABLE public.payments (
  id uuid primary key,
  status text not null,
  amount numeric(20,2) not null,
  currency text not null,
  paid_at timestamptz,
  created_at timestamptz not null
);
CREATE TABLE public.order_items (
  id uuid primary key,
  shop_id uuid not null,
  created_at timestamptz not null
);
CREATE TABLE public.reviews (id uuid primary key, rating numeric, is_published boolean not null default false);
CREATE TABLE public.referrals (id uuid primary key, rewarded_at timestamptz);
CREATE TABLE public.deliveries (id uuid primary key, status text not null);
CREATE TABLE public.disputes (id uuid primary key, status text not null);
CREATE TABLE public.support_tickets (id uuid primary key, status text not null);
CREATE TABLE public.audit_logs (
  id uuid primary key,
  action text not null,
  entity_type text not null,
  created_at timestamptz not null
);

\i supabase/migrations/20261130180000_admin_analytics_snapshot.sql

INSERT INTO public.profiles (id, created_at, is_suspended, country_code, city) VALUES
  ('10000000-0000-4000-8000-000000000001', '2026-11-10T12:00:00Z', false, 'NE', 'Niamey'),
  ('10000000-0000-4000-8000-000000000002', '2026-10-10T12:00:00Z', true, 'NE', 'Zinder');
INSERT INTO public.shops (id, name, status, created_at, city, country_code) VALUES
  ('20000000-0000-4000-8000-000000000001', 'Atelier Test', 'active', '2026-11-11T12:00:00Z', 'Niamey', 'NE');
INSERT INTO public.categories (id, name) VALUES ('30000000-0000-4000-8000-000000000001', 'Mode');
INSERT INTO public.products (id, name, status, created_at, category_id, shop_id, base_price, currency, stock_quantity) VALUES
  ('40000000-0000-4000-8000-000000000001', 'Produit Test', 'active', '2026-11-12T12:00:00Z', '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 12500, 'XOF', 7);
INSERT INTO public.orders (id, status, created_at) VALUES
  ('50000000-0000-4000-8000-000000000001', 'confirmed', '2026-11-13T12:00:00Z');
INSERT INTO public.payments (id, status, amount, currency, paid_at, created_at) VALUES
  ('60000000-0000-4000-8000-000000000001', 'paid', 12500, 'XOF', '2026-11-14T12:00:00Z', '2026-11-14T12:00:00Z'),
  ('60000000-0000-4000-8000-000000000002', 'paid', 25, 'USD', '2026-11-15T12:00:00Z', '2026-11-15T12:00:00Z');
INSERT INTO public.order_items (id, shop_id, created_at) VALUES
  ('70000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '2026-11-13T12:00:00Z');
INSERT INTO public.reviews (id, rating, is_published) VALUES ('80000000-0000-4000-8000-000000000001', 5, true);
INSERT INTO public.referrals (id, rewarded_at) VALUES ('90000000-0000-4000-8000-000000000001', '2026-11-16T12:00:00Z');
INSERT INTO public.deliveries (id, status) VALUES ('a0000000-0000-4000-8000-000000000001', 'delivered');
INSERT INTO public.disputes (id, status) VALUES ('b0000000-0000-4000-8000-000000000001', 'open');
INSERT INTO public.support_tickets (id, status) VALUES ('c0000000-0000-4000-8000-000000000001', 'open');
INSERT INTO public.audit_logs (id, action, entity_type, created_at) VALUES
  ('d0000000-0000-4000-8000-000000000001', 'product_created', 'product', '2026-11-17T12:00:00Z');

BEGIN;
SELECT set_config('app.analytics_permission', 'true', true);
SELECT set_config('app.analytics_role', 'super_admin', true);

DO $assert$
DECLARE
  snapshot jsonb;
  xof_amount numeric;
  usd_amount numeric;
BEGIN
  snapshot := public.admin_analytics_snapshot('2026-11-01T00:00:00Z', '2026-12-01T00:00:00Z');

  IF snapshot->'kpis'->>'usersTotal' <> '2' THEN RAISE EXCEPTION 'usersTotal mismatch'; END IF;
  IF snapshot->'kpis'->>'usersPeriod' <> '1' THEN RAISE EXCEPTION 'usersPeriod mismatch'; END IF;
  IF snapshot->'kpis'->>'usersPrevious' <> '1' THEN RAISE EXCEPTION 'usersPrevious mismatch'; END IF;
  IF snapshot->'kpis'->>'paidPaymentsPeriod' <> '2' THEN RAISE EXCEPTION 'paid payment count mismatch'; END IF;
  IF jsonb_array_length(snapshot->'paymentsByCurrency') <> 2 THEN RAISE EXCEPTION 'currencies were incorrectly merged'; END IF;

  SELECT (entry->>'amount')::numeric INTO xof_amount
  FROM jsonb_array_elements(snapshot->'paymentsByCurrency') entry WHERE entry->>'currency' = 'XOF';
  SELECT (entry->>'amount')::numeric INTO usd_amount
  FROM jsonb_array_elements(snapshot->'paymentsByCurrency') entry WHERE entry->>'currency' = 'USD';
  IF xof_amount <> 12500 OR usd_amount <> 25 THEN RAISE EXCEPTION 'currency totals mismatch'; END IF;

  IF jsonb_array_length(snapshot->'trend') <> 30 THEN RAISE EXCEPTION 'daily trend length mismatch'; END IF;
  IF jsonb_array_length(snapshot->'products') <> 1 THEN RAISE EXCEPTION 'product detail missing'; END IF;
  IF snapshot->'shops'->0->>'orderItems' <> '1' THEN RAISE EXCEPTION 'shop order-item count mismatch'; END IF;
  IF snapshot->'activity'->0 ? 'description' THEN RAISE EXCEPTION 'freeform audit description should not be exposed'; END IF;
  IF NOT has_function_privilege('authenticated', 'public.admin_analytics_snapshot(timestamptz,timestamptz)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated role should have execute privilege';
  END IF;
  IF has_function_privilege('anon', 'public.admin_analytics_snapshot(timestamptz,timestamptz)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anonymous role must not have execute privilege';
  END IF;
END
$assert$;

SELECT set_config('app.analytics_permission', 'false', true);
DO $permission$
BEGIN
  PERFORM public.admin_analytics_snapshot('2026-11-01T00:00:00Z', '2026-12-01T00:00:00Z');
  RAISE EXCEPTION 'permission check did not reject the caller';
EXCEPTION WHEN insufficient_privilege THEN
  NULL;
END
$permission$;

SELECT set_config('app.analytics_permission', 'true', true);
SELECT set_config('app.analytics_role', 'admin', true);
DO $role_denial$
BEGIN
  PERFORM public.admin_analytics_snapshot('2026-11-01T00:00:00Z', '2026-12-01T00:00:00Z');
  RAISE EXCEPTION 'non-Super-Admin role was not rejected';
EXCEPTION WHEN insufficient_privilege THEN
  NULL;
END
$role_denial$;

SELECT set_config('app.analytics_role', 'super_admin', true);
DO $bounds$
BEGIN
  PERFORM public.admin_analytics_snapshot('2024-01-01T00:00:00Z', '2026-12-01T00:00:00Z');
  RAISE EXCEPTION 'period bound did not reject a range over 366 days';
EXCEPTION WHEN invalid_parameter_value THEN
  NULL;
END
$bounds$;
ROLLBACK;
