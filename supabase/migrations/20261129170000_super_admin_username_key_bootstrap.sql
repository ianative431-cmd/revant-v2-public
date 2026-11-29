-- Super Admin access: one-time private bootstrap, then username + 256-bit key only.
-- This migration deliberately leaves finance, settings, associate-management, and device RPC behavior unchanged.

create table if not exists public.super_admin_bootstrap_token_claims (
  id smallint primary key default 1 check (id = 1),
  user_id uuid not null references auth.users(id) on delete restrict,
  claimed_at timestamptz not null default now()
);
alter table public.super_admin_bootstrap_token_claims enable row level security;
revoke all on table public.super_admin_bootstrap_token_claims from public, anon, authenticated;
grant select, insert on table public.super_admin_bootstrap_token_claims to service_role;

create or replace function public.claim_super_admin_bootstrap_token(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  affected integer;
begin
  if p_user_id is null
     or exists (select 1 from public.super_admin_identities)
     or not exists (
       select 1 from public.user_roles
       where user_id = p_user_id and role = 'super_admin'
     ) then
    return false;
  end if;

  insert into public.super_admin_bootstrap_token_claims(id, user_id)
  values (1, p_user_id)
  on conflict (id) do nothing;
  get diagnostics affected = row_count;

  if affected = 1 then return true; end if;
  return exists (
    select 1 from public.super_admin_bootstrap_token_claims
    where id = 1 and user_id = p_user_id
  );
end;
$function$;

revoke all on function public.claim_super_admin_bootstrap_token(uuid) from public, anon, authenticated;
grant execute on function public.claim_super_admin_bootstrap_token(uuid) to service_role;

create or replace function public.finalize_super_admin_bootstrap_without_device(
  p_user_id uuid, p_operation_id uuid
) returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  pending_first_name text;
  pending_first_name_normalized text;
  pending_salt text;
  pending_digest text;
begin
  if not exists (
    select 1 from public.super_admin_bootstrap_token_claims
    where id = 1 and user_id = p_user_id
  ) or not exists (
    select 1 from public.user_roles
    where user_id = p_user_id and role = 'super_admin'
  ) then
    return false;
  end if;

  select first_name, first_name_normalized, access_key_salt, access_key_digest
    into pending_first_name, pending_first_name_normalized, pending_salt, pending_digest
  from public.super_admin_bootstrap_pending
  where user_id = p_user_id and operation_id = p_operation_id and expires_at > now()
  for update;
  if not found then return false; end if;

  perform 1 from public.super_admin_bootstrap_claims
  where id = 1 and user_id = p_user_id and expires_at > now()
  for update;
  if not found or exists (select 1 from public.super_admin_identities) then return false; end if;

  insert into public.super_admin_identities (
    user_id, first_name, last_name, first_name_normalized, last_name_normalized,
    access_key_salt, access_key_digest
  ) values (
    p_user_id, pending_first_name, 'Super Admin', pending_first_name_normalized, 'super admin',
    pending_salt, pending_digest
  );

  delete from public.super_admin_bootstrap_pending
  where user_id = p_user_id and operation_id = p_operation_id;
  delete from public.super_admin_bootstrap_claims
  where id = 1 and user_id = p_user_id;

  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (
    p_user_id, 'super_admin_identity_configured', 'super_admin_identity', p_user_id,
    'Initialisation privée par jeton à usage unique',
    jsonb_build_object('login_method', 'username_access_key', 'totp_required', false, 'device_binding', false)
  );

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, description, metadata)
  values (
    p_user_id, 'create'::public.audit_action, 'super_admin_identity', p_user_id,
    'Super Admin personal access initialized',
    jsonb_build_object('login_method', 'username_access_key', 'totp_required', false, 'device_binding', false)
  );

  return true;
end;
$function$;

revoke all on function public.finalize_super_admin_bootstrap_without_device(uuid, uuid) from public, anon, authenticated;
grant execute on function public.finalize_super_admin_bootstrap_without_device(uuid, uuid) to service_role;

-- General dashboard access depends on the real database role, not TOTP or a device cookie.
create or replace function public.has_any_admin_role()
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role in ('super_admin','admin','moderator','finance_admin','support_admin','kyc_admin','catalog_admin')
  );
$function$;

create or replace function public.current_user_has_permission(p_permission_key text)
returns boolean
language sql
stable
security invoker
set search_path to ''
as $function$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role = ur.role
    join public.permissions p on p.id = rp.permission_id
    where ur.user_id = (select auth.uid())
      and p.key = p_permission_key
  );
$function$;

create or replace function public.admin_operations_snapshot()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid()) and ur.role = 'super_admin'
  ) then
    raise exception 'forbidden';
  end if;

  return private.admin_operations_snapshot();
end;
$function$;
