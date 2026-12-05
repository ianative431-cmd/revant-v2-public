-- One-time, email-bound invitations for Admin-owned teams.
-- The invite token is hashed before storage and can be accepted only by the matching verified account.

revoke all on function public.admin_team_add_member(uuid, text[]) from public, anon, authenticated;
drop function public.admin_team_add_member(uuid, text[]);

create table if not exists public.admin_team_invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.admin_teams(id) on delete cascade,
  email text not null check (
    email = lower(trim(email))
    and email ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
  ),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  permission_keys text[] not null check (cardinality(permission_keys) > 0),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  invited_by uuid not null references auth.users(id),
  accepted_by uuid references auth.users(id),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists admin_team_invites_team_status_idx
  on public.admin_team_invites(team_id, status, expires_at);
create index if not exists admin_team_invites_email_idx
  on public.admin_team_invites(email, status);
create unique index if not exists admin_team_invites_one_pending_idx
  on public.admin_team_invites(team_id, email)
  where status = 'pending';

alter table public.admin_team_invites enable row level security;
revoke all on public.admin_team_invites from anon, authenticated;
grant all on public.admin_team_invites to service_role;

create or replace function public.admin_team_create_invite(
  p_email text,
  p_permission_keys text[],
  p_token_hash text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_email text := lower(trim(coalesce(p_email, '')));
  v_team_id uuid;
  v_invite_id uuid;
  v_invalid_count integer;
begin
  if v_actor is null
    or not exists (select 1 from public.user_roles where user_id = v_actor and role = 'admin'::public.user_role)
    or not public.current_user_has_permission('team.manage') then
    raise exception 'forbidden';
  end if;
  if v_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then raise exception 'invalid_email'; end if;
  if p_token_hash is null or lower(p_token_hash) !~ '^[a-f0-9]{64}$' then raise exception 'invalid_invite_token'; end if;
  if coalesce(cardinality(p_permission_keys), 0) = 0 then raise exception 'at_least_one_permission_required'; end if;

  select count(*) into v_invalid_count
  from unnest(coalesce(p_permission_keys, array[]::text[])) requested(key)
  where requested.key not in (
    'users.view', 'users.manage', 'products.view', 'products.manage',
    'shops.view', 'shops.manage', 'catalog.manage', 'support.manage',
    'marketing.manage'
  ) or not public.current_user_has_permission(requested.key);
  if v_invalid_count > 0 then raise exception 'permission_outside_admin_scope'; end if;

  insert into public.admin_teams(owner_user_id)
  values (v_actor)
  on conflict (owner_user_id) do update set updated_at = now()
  returning id into v_team_id;

  update public.admin_team_invites
  set status = 'revoked'
  where team_id = v_team_id and email = v_email and status = 'pending';

  insert into public.admin_team_invites(team_id, email, token_hash, permission_keys, invited_by, expires_at)
  values (v_team_id, v_email, lower(p_token_hash), p_permission_keys, v_actor, now() + interval '24 hours')
  returning id into v_invite_id;

  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (v_actor, 'admin_team_invite_created', 'invite', v_invite_id, 'Invitation à rejoindre l’équipe Admin', jsonb_build_object('email', v_email, 'permission_keys', p_permission_keys, 'expires_at', now() + interval '24 hours'));
  return v_invite_id;
end;
$function$;

create or replace function public.admin_team_accept_invite(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_invite_id uuid;
  v_team_id uuid;
  v_invite_email text;
  v_permission_keys text[];
  v_invited_by uuid;
  v_owner_id uuid;
  v_member_id uuid;
  v_invalid_count integer;
begin
  if v_actor is null then raise exception 'authentication_required'; end if;
  select lower(trim(u.email)), u.email_confirmed_at
  into v_email, v_email_confirmed_at
  from auth.users u
  where u.id = v_actor;
  if v_email is null or v_email_confirmed_at is null then raise exception 'email_not_verified'; end if;
  if p_token_hash is null or lower(p_token_hash) !~ '^[a-f0-9]{64}$' then raise exception 'invite_invalid_or_expired'; end if;

  select i.id, i.team_id, i.email, i.permission_keys, i.invited_by, t.owner_user_id
  into v_invite_id, v_team_id, v_invite_email, v_permission_keys, v_invited_by, v_owner_id
  from public.admin_team_invites i
  join public.admin_teams t on t.id = i.team_id
  where i.token_hash = lower(p_token_hash)
    and i.status = 'pending'
    and i.expires_at > now()
  for update of i;
  if v_invite_id is null then raise exception 'invite_invalid_or_expired'; end if;
  if v_email <> v_invite_email then raise exception 'invite_email_mismatch'; end if;

  if exists (
    select 1 from public.user_roles
    where user_id = v_actor and role in (
      'super_admin'::public.user_role, 'admin'::public.user_role,
      'moderator'::public.user_role, 'finance_admin'::public.user_role,
      'support_admin'::public.user_role, 'kyc_admin'::public.user_role,
      'catalog_admin'::public.user_role, 'associate'::public.user_role
    )
  ) then raise exception 'admin_account_not_eligible'; end if;
  if exists (select 1 from public.admin_team_members where user_id = v_actor) then raise exception 'already_team_member'; end if;
  if not exists (
    select 1 from public.user_roles
    where user_id = v_owner_id and role = 'admin'::public.user_role
  ) then raise exception 'team_owner_not_active'; end if;

  -- Re-check that every invited permission is still within the owner's current effective permissions.
  select count(*) into v_invalid_count
  from unnest(v_permission_keys) requested(key)
  where requested.key not in (
    'users.view', 'users.manage', 'products.view', 'products.manage',
    'shops.view', 'shops.manage', 'catalog.manage', 'support.manage',
    'marketing.manage'
  ) or not coalesce(
    (
      select o.granted
      from public.admin_user_permission_overrides o
      join public.permissions p on p.id = o.permission_id
      where o.user_id = v_owner_id and p.key = requested.key
      limit 1
    ),
    exists (
      select 1
      from public.user_roles ur
      join public.role_permissions rp on rp.role = ur.role
      join public.permissions p on p.id = rp.permission_id
      where ur.user_id = v_owner_id and p.key = requested.key
    )
  );
  if v_invalid_count > 0 then raise exception 'invite_permissions_no_longer_allowed'; end if;

  insert into public.admin_team_members(team_id, user_id, status, added_by)
  values (v_team_id, v_actor, 'active', v_invited_by)
  returning id into v_member_id;

  insert into public.admin_team_permissions(member_id, permission_id, granted_by)
  select v_member_id, p.id, v_invited_by
  from public.permissions p
  where p.key = any(v_permission_keys)
  on conflict do nothing;

  update public.admin_team_invites
  set status = 'accepted', accepted_by = v_actor, accepted_at = now()
  where id = v_invite_id;

  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (v_owner_id, 'admin_team_invite_accepted', 'user', v_actor, 'Invitation à l’équipe Admin acceptée', jsonb_build_object('invite_id', v_invite_id, 'permission_keys', v_permission_keys));
  return v_member_id;
end;
$function$;

create or replace function public.admin_team_revoke_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_email text;
begin
  if v_actor is null
    or not exists (select 1 from public.user_roles where user_id = v_actor and role = 'admin'::public.user_role)
    or not public.current_user_has_permission('team.manage') then raise exception 'forbidden'; end if;
  update public.admin_team_invites i
  set status = 'revoked'
  from public.admin_teams t
  where i.team_id = t.id
    and t.owner_user_id = v_actor
    and i.id = p_invite_id
    and i.status = 'pending'
  returning i.email into v_email;
  if v_email is null then raise exception 'invalid_target'; end if;
  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (v_actor, 'admin_team_invite_revoked', 'invite', p_invite_id, 'Invitation à l’équipe Admin révoquée', jsonb_build_object('email', v_email));
end;
$function$;

revoke all on function public.admin_team_create_invite(text, text[], text) from public, anon;
revoke all on function public.admin_team_accept_invite(text) from public, anon;
revoke all on function public.admin_team_revoke_invite(uuid) from public, anon;
grant execute on function public.admin_team_create_invite(text, text[], text) to authenticated;
grant execute on function public.admin_team_accept_invite(text) to authenticated;
grant execute on function public.admin_team_revoke_invite(uuid) to authenticated;
