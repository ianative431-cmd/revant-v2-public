-- Per-user permission overrides for administrative accounts.
-- Explicit overrides take precedence over role_permissions, but never create admin access by themselves.
create table if not exists public.admin_user_permission_overrides (
  user_id uuid not null references auth.users(id) on delete cascade,
  permission_id bigint not null references public.permissions(id) on delete cascade,
  granted boolean not null,
  changed_by uuid not null references auth.users(id),
  note text,
  updated_at timestamptz not null default now(),
  constraint admin_user_permission_overrides_pkey primary key (user_id, permission_id),
  constraint admin_user_permission_overrides_note_length check (note is null or length(note) <= 500)
);

alter table public.admin_user_permission_overrides enable row level security;
revoke all on table public.admin_user_permission_overrides from anon, authenticated;
grant select on table public.admin_user_permission_overrides to authenticated;

drop policy if exists "super admins view individual permission overrides"
  on public.admin_user_permission_overrides;
create policy "super admins view individual permission overrides"
  on public.admin_user_permission_overrides for select to authenticated
  using (exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role = 'super_admin'::public.user_role
  ));

create or replace function public.current_user_has_permission(p_permission_key text)
returns boolean language sql stable security definer set search_path to ''
as $function$
  select case
    when exists (
      select 1 from public.user_roles ur
      where ur.user_id = (select auth.uid())
        and ur.role = 'super_admin'::public.user_role
    ) then true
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
      (select o.granted
       from public.admin_user_permission_overrides o
       join public.permissions p on p.id = o.permission_id
       where o.user_id = (select auth.uid()) and p.key = p_permission_key
       limit 1),
      exists (
        select 1 from public.user_roles ur
        join public.role_permissions rp on rp.role = ur.role
        join public.permissions p on p.id = rp.permission_id
        where ur.user_id = (select auth.uid()) and p.key = p_permission_key
      )
    )
  end;
$function$;

revoke all on function public.current_user_has_permission(text) from public, anon;
grant execute on function public.current_user_has_permission(text) to authenticated, service_role;

-- p_granted=true grants, false denies, NULL removes the override and restores inheritance.
create or replace function public.admin_set_member_permission_override(
  p_user_id uuid, p_permission_key text, p_granted boolean, p_note text default null
)
returns void language plpgsql security definer set search_path to ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_permission_id bigint;
  v_old_granted boolean;
  v_old_exists boolean;
begin
  if v_actor is null or not exists (
    select 1 from public.user_roles ur
    where ur.user_id = v_actor and ur.role = 'super_admin'::public.user_role
  ) then raise exception 'forbidden'; end if;

  if p_user_id is null or p_user_id = v_actor then raise exception 'invalid_target'; end if;
  if p_note is not null and length(trim(p_note)) > 500 then raise exception 'note_too_long'; end if;

  if exists (
    select 1 from public.user_roles ur
    where ur.user_id = p_user_id and ur.role = 'super_admin'::public.user_role
  ) then raise exception 'super_admin_protected'; end if;

  if not exists (
    select 1 from public.user_roles ur
    where ur.user_id = p_user_id
      and ur.role in (
        'admin'::public.user_role, 'moderator'::public.user_role,
        'finance_admin'::public.user_role, 'support_admin'::public.user_role,
        'kyc_admin'::public.user_role, 'catalog_admin'::public.user_role,
        'associate'::public.user_role
      )
  ) then raise exception 'invalid_admin_target'; end if;

  select p.id into v_permission_id from public.permissions p
  where p.key = trim(p_permission_key);
  if v_permission_id is null then raise exception 'permission_not_found'; end if;

  select o.granted into v_old_granted
  from public.admin_user_permission_overrides o
  where o.user_id = p_user_id and o.permission_id = v_permission_id;
  v_old_exists := found;

  if p_granted is null then
    delete from public.admin_user_permission_overrides
    where user_id = p_user_id and permission_id = v_permission_id;
  else
    insert into public.admin_user_permission_overrides
      (user_id, permission_id, granted, changed_by, note, updated_at)
    values (p_user_id, v_permission_id, p_granted, v_actor, nullif(trim(p_note), ''), now())
    on conflict (user_id, permission_id) do update
      set granted = excluded.granted, changed_by = excluded.changed_by,
          note = excluded.note, updated_at = now();
  end if;

  insert into public.admin_actions
    (admin_id, action, target_type, target_id, reason, metadata)
  values (
    v_actor, 'set_member_permission_override', 'user', p_user_id,
    nullif(trim(p_note), ''),
    jsonb_build_object('permission_key', trim(p_permission_key),
      'previous_override_exists', v_old_exists, 'previous_granted', v_old_granted,
      'granted', p_granted, 'reset_to_role_default', p_granted is null)
  );

  insert into public.audit_logs
    (actor_id, action, entity_type, entity_id, description, metadata)
  values (
    v_actor, 'permission_change'::public.audit_action, 'user', p_user_id,
    case when p_granted is null then 'Permission individuelle réinitialisée'
         when p_granted then 'Permission individuelle accordée'
         else 'Permission individuelle retirée' end,
    jsonb_build_object('permission_key', trim(p_permission_key),
      'previous_override_exists', v_old_exists, 'previous_granted', v_old_granted,
      'granted', p_granted, 'reset_to_role_default', p_granted is null)
  );
end;
$function$;

revoke all on function public.admin_set_member_permission_override(uuid, text, boolean, text)
  from public, anon, authenticated;
grant execute on function public.admin_set_member_permission_override(uuid, text, boolean, text)
  to authenticated;
