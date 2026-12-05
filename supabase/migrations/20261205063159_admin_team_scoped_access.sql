-- Independent Admin-owned teams. Team members keep their own Revant Auth account and never receive a global admin role.

insert into public.permissions(key, description)
values ('team.manage', 'Manage the current Admin account team')
on conflict (key) do update set description = excluded.description;

insert into public.role_permissions(role, permission_id)
select 'admin'::public.user_role, p.id
from public.permissions p
where p.key = 'team.manage'
on conflict do nothing;

create table if not exists public.admin_teams (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null default 'Équipe Admin' check (length(trim(name)) between 2 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.admin_teams(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'suspended')),
  added_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, user_id)
);

create table if not exists public.admin_team_permissions (
  member_id uuid not null references public.admin_team_members(id) on delete cascade,
  permission_id bigint not null references public.permissions(id) on delete cascade,
  granted_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (member_id, permission_id)
);

create index if not exists admin_team_members_team_status_idx on public.admin_team_members(team_id, status);
create index if not exists admin_team_permissions_permission_idx on public.admin_team_permissions(permission_id);

alter table public.admin_teams enable row level security;
alter table public.admin_team_members enable row level security;
alter table public.admin_team_permissions enable row level security;
revoke all on public.admin_teams, public.admin_team_members, public.admin_team_permissions from anon, authenticated;
grant all on public.admin_teams, public.admin_team_members, public.admin_team_permissions to service_role;

create or replace function public.current_user_is_admin_team_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.admin_team_members m
    join public.admin_teams t on t.id = m.team_id
    where m.user_id = (select auth.uid())
      and m.status = 'active'
      and exists (
        select 1 from public.user_roles owner_role
        where owner_role.user_id = t.owner_user_id
          and owner_role.role = 'admin'::public.user_role
      )
  );
$function$;

revoke all on function public.current_user_is_admin_team_member() from public, anon;
grant execute on function public.current_user_is_admin_team_member() to authenticated;

create or replace function public.current_user_has_permission(p_permission_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  with team_context as (
    select m.id as member_id, m.status as member_status, t.owner_user_id
    from public.admin_team_members m
    join public.admin_teams t on t.id = m.team_id
    where m.user_id = (select auth.uid())
  )
  select case
    when exists (
      select 1 from public.user_roles ur
      where ur.user_id = (select auth.uid()) and ur.role = 'super_admin'::public.user_role
    ) then true
    when exists (select 1 from team_context tc where tc.member_status = 'active') then exists (
      select 1
      from team_context tc
      join public.admin_team_permissions tp on tp.member_id = tc.member_id
      join public.permissions p on p.id = tp.permission_id
      where tc.member_status = 'active'
        and p.key = p_permission_key
        and p.key = any(array[
          'users.view', 'users.manage', 'products.view', 'products.manage',
          'shops.view', 'shops.manage', 'catalog.manage', 'support.manage',
          'marketing.manage'
        ]::text[])
        and (
          exists (
            select 1
            from public.admin_user_permission_overrides owner_override
            join public.permissions owner_permission on owner_permission.id = owner_override.permission_id
            where owner_override.user_id = tc.owner_user_id
              and owner_permission.key = p_permission_key
              and owner_override.granted = true
          )
          or (
            not exists (
              select 1
              from public.admin_user_permission_overrides owner_override
              join public.permissions owner_permission on owner_permission.id = owner_override.permission_id
              where owner_override.user_id = tc.owner_user_id
                and owner_permission.key = p_permission_key
            )
            and exists (
              select 1
              from public.user_roles owner_role
              join public.role_permissions owner_role_permission on owner_role_permission.role = owner_role.role
              join public.permissions owner_permission on owner_permission.id = owner_role_permission.permission_id
              where owner_role.user_id = tc.owner_user_id
                and owner_permission.key = p_permission_key
            )
          )
        )
    )
    when p_permission_key = 'payouts.manage' and (
      exists (select 1 from public.admin_access_identities a where a.user_id = (select auth.uid()))
      or exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid()) and ur.role = 'associate'::public.user_role)
    ) then false
    when not exists (
      select 1 from public.user_roles ur
      where ur.user_id = (select auth.uid())
        and ur.role in (
          'admin'::public.user_role, 'moderator'::public.user_role,
          'finance_admin'::public.user_role, 'support_admin'::public.user_role,
          'kyc_admin'::public.user_role, 'catalog_admin'::public.user_role,
          'associate'::public.user_role
        )
    ) then false
    else coalesce(
      (
        select o.granted
        from public.admin_user_permission_overrides o
        join public.permissions p on p.id = o.permission_id
        where o.user_id = (select auth.uid()) and p.key = p_permission_key
        limit 1
      ),
      exists (
        select 1
        from public.user_roles ur
        join public.role_permissions rp on rp.role = ur.role
        join public.permissions p on p.id = rp.permission_id
        where ur.user_id = (select auth.uid()) and p.key = p_permission_key
      )
    )
  end;
$function$;

create or replace function public.admin_team_add_member(p_user_id uuid, p_permission_keys text[] default array[]::text[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_team_id uuid;
  v_member_id uuid;
  v_invalid_count integer;
begin
  if v_actor is null
    or not exists (select 1 from public.user_roles where user_id = v_actor and role = 'admin'::public.user_role)
    or not public.current_user_has_permission('team.manage') then
    raise exception 'forbidden';
  end if;
  if p_user_id is null or p_user_id = v_actor then raise exception 'invalid_target'; end if;
  if not exists (select 1 from auth.users where id = p_user_id) then raise exception 'user_not_found'; end if;
  if exists (
    select 1 from public.user_roles
    where user_id = p_user_id and role in (
      'super_admin'::public.user_role, 'admin'::public.user_role,
      'moderator'::public.user_role, 'finance_admin'::public.user_role,
      'support_admin'::public.user_role, 'kyc_admin'::public.user_role,
      'catalog_admin'::public.user_role, 'associate'::public.user_role
    )
  ) then raise exception 'admin_account_not_eligible'; end if;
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

  insert into public.admin_team_members(team_id, user_id, status, added_by)
  values (v_team_id, p_user_id, 'active', v_actor)
  returning id into v_member_id;

  insert into public.admin_team_permissions(member_id, permission_id, granted_by)
  select v_member_id, p.id, v_actor
  from public.permissions p
  where p.key = any(p_permission_keys)
  on conflict do nothing;

  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (v_actor, 'admin_team_member_added', 'user', p_user_id, 'Ajout à l’équipe Admin personnelle', jsonb_build_object('member_id', v_member_id, 'permission_keys', p_permission_keys));
  return v_member_id;
end;
$function$;

create or replace function public.admin_team_update_member_permissions(p_member_id uuid, p_permission_keys text[])
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_user_id uuid;
  v_invalid_count integer;
begin
  if v_actor is null
    or not exists (select 1 from public.user_roles where user_id = v_actor and role = 'admin'::public.user_role)
    or not public.current_user_has_permission('team.manage') then raise exception 'forbidden'; end if;
  if p_member_id is null or coalesce(cardinality(p_permission_keys), 0) = 0 then raise exception 'invalid_permissions'; end if;
  select m.user_id into v_user_id
  from public.admin_team_members m
  join public.admin_teams t on t.id = m.team_id
  where m.id = p_member_id and t.owner_user_id = v_actor
  for update of m;
  if v_user_id is null then raise exception 'invalid_target'; end if;
  select count(*) into v_invalid_count
  from unnest(coalesce(p_permission_keys, array[]::text[])) requested(key)
  where requested.key not in (
    'users.view', 'users.manage', 'products.view', 'products.manage',
    'shops.view', 'shops.manage', 'catalog.manage', 'support.manage',
    'marketing.manage'
  ) or not public.current_user_has_permission(requested.key);
  if v_invalid_count > 0 then raise exception 'permission_outside_admin_scope'; end if;

  delete from public.admin_team_permissions where member_id = p_member_id;
  insert into public.admin_team_permissions(member_id, permission_id, granted_by)
  select p_member_id, p.id, v_actor
  from public.permissions p
  where p.key = any(p_permission_keys);
  update public.admin_team_members set updated_at = now() where id = p_member_id;
  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (v_actor, 'admin_team_permissions_updated', 'user', v_user_id, 'Modification des permissions de l’équipe Admin', jsonb_build_object('member_id', p_member_id, 'permission_keys', p_permission_keys));
end;
$function$;

create or replace function public.admin_team_set_member_status(p_member_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare v_actor uuid := auth.uid(); v_user_id uuid;
begin
  if v_actor is null
    or not exists (select 1 from public.user_roles where user_id = v_actor and role = 'admin'::public.user_role)
    or not public.current_user_has_permission('team.manage') then raise exception 'forbidden'; end if;
  if p_status not in ('active', 'suspended') then raise exception 'invalid_status'; end if;
  update public.admin_team_members m set status = p_status, updated_at = now()
  from public.admin_teams t
  where m.team_id = t.id and t.owner_user_id = v_actor and m.id = p_member_id
  returning m.user_id into v_user_id;
  if v_user_id is null then raise exception 'invalid_target'; end if;
  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (v_actor, case when p_status = 'active' then 'admin_team_member_reactivated' else 'admin_team_member_suspended' end, 'user', v_user_id, 'Modification du statut d’un membre de l’équipe Admin', jsonb_build_object('member_id', p_member_id, 'status', p_status));
end;
$function$;

create or replace function public.admin_team_remove_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare v_actor uuid := auth.uid(); v_user_id uuid;
begin
  if v_actor is null
    or not exists (select 1 from public.user_roles where user_id = v_actor and role = 'admin'::public.user_role)
    or not public.current_user_has_permission('team.manage') then raise exception 'forbidden'; end if;
  select m.user_id into v_user_id
  from public.admin_team_members m join public.admin_teams t on t.id = m.team_id
  where m.id = p_member_id and t.owner_user_id = v_actor;
  if v_user_id is null then raise exception 'invalid_target'; end if;
  delete from public.admin_team_members where id = p_member_id;
  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (v_actor, 'admin_team_member_removed', 'user', v_user_id, 'Retrait de l’équipe Admin personnelle', jsonb_build_object('member_id', p_member_id));
end;
$function$;

revoke all on function public.admin_team_add_member(uuid, text[]) from public, anon;
revoke all on function public.admin_team_update_member_permissions(uuid, text[]) from public, anon;
revoke all on function public.admin_team_set_member_status(uuid, text) from public, anon;
revoke all on function public.admin_team_remove_member(uuid) from public, anon;
grant execute on function public.admin_team_add_member(uuid, text[]) to authenticated;
grant execute on function public.admin_team_update_member_permissions(uuid, text[]) to authenticated;
grant execute on function public.admin_team_set_member_status(uuid, text) to authenticated;
grant execute on function public.admin_team_remove_member(uuid) to authenticated;
