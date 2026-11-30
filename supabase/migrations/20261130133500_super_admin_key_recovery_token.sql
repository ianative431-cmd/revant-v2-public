-- One-time token gate for recovering the existing Super Admin access key.
-- Reuses the established Supabase Auth password update and key-rotation pending flow.
-- Scope is limited to Super Admin identity recovery.

create table if not exists public.super_admin_key_recovery_claims (
  token_digest text primary key check (token_digest ~ '^[a-f0-9]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null unique,
  claimed_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz
);

alter table public.super_admin_key_recovery_claims enable row level security;
revoke all on table public.super_admin_key_recovery_claims from public, anon, authenticated;
grant select, insert, update on table public.super_admin_key_recovery_claims to service_role;

create or replace function public.begin_super_admin_key_recovery(
  p_user_id uuid,
  p_operation_id uuid,
  p_token_digest text,
  p_expires_at timestamptz
) returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  existing_claim public.super_admin_key_recovery_claims%rowtype;
  affected integer;
begin
  if p_user_id is null or p_operation_id is null
     or p_token_digest is null or p_token_digest !~ '^[a-f0-9]{64}$'
     or p_expires_at <= now()
     or p_expires_at > now() + interval '20 minutes'
     or not exists (
       select 1 from public.user_roles
       where user_id = p_user_id and role = 'super_admin'
     )
     or not exists (
       select 1 from public.super_admin_identities
       where user_id = p_user_id
     ) then
    return null;
  end if;

  select * into existing_claim
  from public.super_admin_key_recovery_claims
  where token_digest = p_token_digest
  for update;

  if found then
    if existing_claim.user_id <> p_user_id or existing_claim.consumed_at is not null then
      return null;
    end if;

    if existing_claim.expires_at > now() then
      return existing_claim.operation_id;
    end if;

    update public.super_admin_key_recovery_claims
      set operation_id = p_operation_id,
          claimed_at = now(),
          expires_at = p_expires_at
    where token_digest = p_token_digest;
    return p_operation_id;
  end if;

  insert into public.super_admin_key_recovery_claims(
    token_digest, user_id, operation_id, expires_at
  ) values (
    p_token_digest, p_user_id, p_operation_id, p_expires_at
  )
  on conflict (token_digest) do nothing;
  get diagnostics affected = row_count;

  if affected = 1 then return p_operation_id; end if;

  select * into existing_claim
  from public.super_admin_key_recovery_claims
  where token_digest = p_token_digest
  for update;

  if found and existing_claim.user_id = p_user_id
     and existing_claim.consumed_at is null
     and existing_claim.expires_at > now() then
    return existing_claim.operation_id;
  end if;

  return null;
end;
$function$;

create or replace function public.finalize_super_admin_key_recovery(
  p_user_id uuid,
  p_operation_id uuid,
  p_token_digest text
) returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  pending_salt text;
  pending_digest text;
begin
  if p_token_digest is null or p_token_digest !~ '^[a-f0-9]{64}$'
     or not exists (
       select 1 from public.user_roles
       where user_id = p_user_id and role = 'super_admin'
     ) then
    return false;
  end if;

  perform 1
  from public.super_admin_key_recovery_claims
  where token_digest = p_token_digest
    and user_id = p_user_id
    and operation_id = p_operation_id
    and consumed_at is null
    and expires_at > now()
  for update;
  if not found then return false; end if;

  select access_key_salt, access_key_digest
    into pending_salt, pending_digest
  from public.super_admin_key_rotation_pending
  where user_id = p_user_id
    and operation_id = p_operation_id
    and expires_at > now()
  for update;
  if not found then return false; end if;

  update public.super_admin_identities
    set access_key_salt = pending_salt,
        access_key_digest = pending_digest,
        updated_at = now()
  where user_id = p_user_id;
  if not found then return false; end if;

  delete from public.super_admin_key_rotation_pending
  where user_id = p_user_id and operation_id = p_operation_id;

  update public.super_admin_key_recovery_claims
    set consumed_at = now()
  where token_digest = p_token_digest
    and user_id = p_user_id
    and operation_id = p_operation_id;

  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (
    p_user_id,
    'super_admin_access_key_rotated',
    'super_admin_identity',
    p_user_id,
    'Réinitialisation privée de la clé par jeton à usage unique',
    jsonb_build_object('login_method', 'username_access_key', 'recovery_token_consumed', true)
  );

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, description, metadata)
  values (
    p_user_id,
    'update'::public.audit_action,
    'super_admin_identity',
    p_user_id,
    'Super Admin personal access key rotated through one-time recovery token',
    jsonb_build_object('login_method', 'username_access_key', 'recovery_token_consumed', true)
  );

  return true;
end;
$function$;

revoke all on function public.begin_super_admin_key_recovery(uuid, uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.finalize_super_admin_key_recovery(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.begin_super_admin_key_recovery(uuid, uuid, text, timestamptz) to service_role;
grant execute on function public.finalize_super_admin_key_recovery(uuid, uuid, text) to service_role;
