-- Service calls are made only after the corresponding owner or team session guard.
-- Existing identities retain their grants. Profiles are applied in one transaction.
insert into public.permissions(key,description) values ('messages.view','Consulter le suivi des conversations')
on conflict (key) do nothing;

alter table public.admin_access_identities add column workspace_roles text[];

create function private.configure_admin_workspace(
 p_actor uuid,p_target uuid,p_operation text,p_label text,p_login text,p_salt text,p_digest text,
 p_roles text[],p_keys text[]
) returns void language plpgsql security definer set search_path='' as $$
declare old_active boolean;
begin
 if not exists(select 1 from public.user_roles where user_id=p_actor and role='super_admin')
   or p_target=p_actor or p_operation is null then raise exception 'forbidden'; end if;
 perform 1 from auth.users where id=p_target and raw_app_meta_data->>'revant_manual_admin'='true' for update;
 if not found then raise exception 'invalid_target'; end if;
 select active into old_active from public.admin_access_identities
 where user_id=p_target and username_normalized like 'adm:%' for update;
 if p_operation='roles' then
   if old_active is not true or not exists(select 1 from public.user_roles where user_id=p_target and role='admin')
     or exists(select 1 from public.user_roles where user_id=p_target and role not in ('buyer','admin'))
     then raise exception 'invalid_target'; end if;
 else
   perform private.manage_manual_administrator(p_actor,p_target,p_operation,p_label,p_login,p_salt,p_digest);
 end if;
 if p_operation in ('create','roles') or (p_operation='rotate' and old_active is false) then
   if coalesce(cardinality(p_roles),0)=0 or not p_roles <@ array['operations','finance','communication','support','catalogue']
      or p_keys is null or not ('team.manage'=any(p_keys))
      or not p_keys <@ array['users.view','users.manage','products.view','products.manage','shops.view','shops.manage',
        'catalog.manage','support.manage','marketing.manage','messages.view','finance.view','audit.view','team.manage']
      or (('finance.view'=any(p_keys)) is distinct from ('finance'=any(p_roles)))
     then raise exception 'invalid_scope'; end if;
   insert into public.admin_user_permission_overrides(user_id,permission_id,granted,changed_by,note)
    select p_target,id,key=any(p_keys),p_actor,'Profil · '||array_to_string(p_roles,', ')
    from public.permissions
    on conflict(user_id,permission_id) do update set granted=excluded.granted,
     changed_by=p_actor,note=excluded.note,updated_at=now();
   update public.admin_access_identities set workspace_roles=p_roles,updated_at=now(),updated_by=p_actor where user_id=p_target;
   update public.admin_access_sessions set revoked_at=now() where user_id=p_target and revoked_at is null;
   insert into public.admin_actions(admin_id,action,target_type,target_id,reason,metadata)
    values(p_actor,'workspace_roles','user',p_target,'Profils administrateur',jsonb_build_object('roles',p_roles));
 end if;
 if p_operation in ('roles','revoke') then
   update public.admin_team_invites set status='revoked' where status='pending'
     and team_id in(select id from public.admin_teams where owner_user_id=p_target);
   -- A scope reduction must not silently restore previous grants on later expansion.
   delete from public.admin_team_permissions d using public.admin_team_members m,public.admin_teams t,public.permissions p
    where d.member_id=m.id and t.id=m.team_id and t.owner_user_id=p_target and d.permission_id=p.id
     and (p_operation='revoke' or not (p.key=any(p_keys)));
   update public.admin_team_members m set status='suspended',updated_at=now()
     where m.team_id in(select id from public.admin_teams where owner_user_id=p_target)
       and not exists(select 1 from public.admin_team_permissions where member_id=m.id);
   update public.admin_access_sessions set revoked_at=now() where revoked_at is null and user_id in
     (select m.user_id from public.admin_team_members m join public.admin_teams t on t.id=m.team_id where t.owner_user_id=p_target);
 end if;
end $$;
revoke all on function private.configure_admin_workspace(uuid,uuid,text,text,text,text,text,text[],text[]) from public,anon,authenticated;
grant execute on function private.configure_admin_workspace(uuid,uuid,text,text,text,text,text,text[],text[]) to service_role;
create function public.configure_admin_workspace(
 p_actor uuid,p_target uuid,p_operation text,p_label text,p_login text,p_salt text,p_digest text,
 p_roles text[],p_keys text[]
) returns void language sql security invoker set search_path='' as $$ select private.configure_admin_workspace($1,$2,$3,$4,$5,$6,$7,$8,$9) $$;
revoke all on function public.configure_admin_workspace(uuid,uuid,text,text,text,text,text,text[],text[]) from public,anon,authenticated;
grant execute on function public.configure_admin_workspace(uuid,uuid,text,text,text,text,text,text[],text[]) to service_role;

-- Team accounts never receive a global role. The database rechecks the owner's
-- current permission overrides under the same lock used for profile changes.
create function private.manage_workspace_member(
 p_actor uuid,p_owner uuid,p_target uuid,p_operation text,p_label text,p_login text,p_salt text,p_digest text,p_keys text[]
) returns void language plpgsql security definer set search_path='' as $$
declare team uuid; member uuid; allowed text[]; manual boolean;
begin
 if p_actor is null or p_owner is null or p_target is null or p_actor=p_target or p_owner=p_target
    or (p_actor<>p_owner and not exists(select 1 from public.user_roles where user_id=p_actor and role='super_admin'))
    then raise exception 'forbidden'; end if;
 perform 1 from public.admin_access_identities where user_id=p_owner and active and username_normalized like 'adm:%' for update;
 if not found or not exists(select 1 from public.user_roles where user_id=p_owner and role='admin')
   or not exists(select 1 from public.profiles where id=p_owner and not is_suspended)
   then raise exception 'invalid_owner'; end if;
 select coalesce(array_agg(p.key),array[]::text[]) into allowed from public.permissions p
   left join public.admin_user_permission_overrides o on o.permission_id=p.id and o.user_id=p_owner
   where coalesce(o.granted,exists(select 1 from public.role_permissions where permission_id=p.id and role='admin'));
 if not ('team.manage'=any(allowed)) then raise exception 'forbidden'; end if;
 if p_operation in ('create','update') and (coalesce(cardinality(p_keys),0)=0 or not p_keys <@ allowed
   or not p_keys <@ array['users.view','users.manage','products.view','products.manage','shops.view','shops.manage','catalog.manage','support.manage','marketing.manage'])
   then raise exception 'invalid_scope'; end if;
 select coalesce(raw_app_meta_data->>'revant_manual_member'='true',false) into manual from auth.users where id=p_target for update;
 if not found or exists(select 1 from public.user_roles where user_id=p_target and role not in ('buyer','seller'))
   then raise exception 'invalid_target'; end if;
 if p_operation='create' then
   if not manual or p_login is null or p_login !~ '^adm:[0-9a-f]{56}$' then raise exception 'invalid_member'; end if;
   insert into public.admin_teams(owner_user_id) values(p_owner)
     on conflict(owner_user_id) do update set updated_at=now() returning id into team;
   insert into public.admin_team_members(team_id,user_id,added_by) values(team,p_target,p_actor) returning id into member;
   insert into public.profiles(id,display_name,first_name,last_name)
    values(p_target,replace(p_label,' · ',' '),split_part(p_label,' · ',2),split_part(p_label,' · ',1))
    on conflict(id) do update set display_name=excluded.display_name,first_name=excluded.first_name,last_name=excluded.last_name;
   insert into public.admin_access_identities(user_id,username,username_normalized,access_key_salt,access_key_digest,created_by,updated_by,workspace_roles)
    values(p_target,p_label,p_login,p_salt,p_digest,p_actor,p_actor,array['member']);
 else
   select m.id into member from public.admin_team_members m join public.admin_teams t on m.team_id=t.id
    where m.user_id=p_target and t.owner_user_id=p_owner for update of m;
   if not found then raise exception 'invalid_member'; end if;
   if p_operation='rotate' and manual then
     update public.admin_access_identities set access_key_salt=p_salt,access_key_digest=p_digest,updated_by=p_actor,updated_at=now()
       where user_id=p_target and workspace_roles=array['member'] and active;
     if not found then raise exception 'invalid_member'; end if;
   elsif p_operation='suspend' then
     update public.admin_team_members set status='suspended',updated_at=now() where id=member;
   elsif p_operation='remove' then
     delete from public.admin_team_members where id=member;
     if manual then
       update public.admin_access_identities set active=false,revoked_at=now(),updated_by=p_actor,
         username_normalized='removed:'||p_target::text where user_id=p_target and workspace_roles=array['member'];
     end if;
   elsif p_operation is distinct from 'update' then raise exception 'invalid_operation'; end if;
 end if;
 if p_operation in ('create','update') then
   delete from public.admin_team_permissions where member_id=member;
   insert into public.admin_team_permissions(member_id,permission_id,granted_by)
    select member,id,p_actor from public.permissions where key=any(p_keys);
   update public.admin_team_members set status='active',updated_at=now() where id=member;
 end if;
 update public.admin_access_sessions set revoked_at=now() where user_id=p_target and revoked_at is null;
 insert into public.admin_actions(admin_id,action,target_type,target_id,reason,metadata)
 values(p_actor,'workspace_member_'||p_operation,'user',p_target,'Gestion de l’équipe',jsonb_build_object('owner',p_owner,'permissions',p_keys));
end $$;
revoke all on function private.manage_workspace_member(uuid,uuid,uuid,text,text,text,text,text,text[]) from public,anon,authenticated;
grant execute on function private.manage_workspace_member(uuid,uuid,uuid,text,text,text,text,text,text[]) to service_role;
create function public.manage_workspace_member(
 p_actor uuid,p_owner uuid,p_target uuid,p_operation text,p_label text,p_login text,p_salt text,p_digest text,p_keys text[]
) returns void language sql security invoker set search_path='' as $$ select private.manage_workspace_member($1,$2,$3,$4,$5,$6,$7,$8,$9) $$;
revoke all on function public.manage_workspace_member(uuid,uuid,uuid,text,text,text,text,text,text[]) from public,anon,authenticated;
grant execute on function public.manage_workspace_member(uuid,uuid,uuid,text,text,text,text,text,text[]) to service_role;

create function private.bind_workspace_member(p_target uuid,p_session uuid,p_salt text)
returns void language plpgsql security definer set search_path='' as $$
declare ident uuid;
begin
 select a.id into strict ident from public.admin_access_identities a
 join public.admin_team_members m on m.user_id=a.user_id and m.status='active'
 join public.admin_teams t on t.id=m.team_id
 join public.admin_access_identities owner on owner.user_id=t.owner_user_id and owner.active
 join public.user_roles r on r.user_id=t.owner_user_id and r.role='admin'
 join public.profiles pr on pr.id=t.owner_user_id and not pr.is_suspended
 join public.profiles mp on mp.id=m.user_id and not mp.is_suspended
 where a.user_id=p_target and a.access_key_salt=p_salt and a.active and a.workspace_roles=array['member']
   and exists(select 1 from auth.sessions where id=p_session and user_id=p_target)
   and not exists(select 1 from public.user_roles where user_id=p_target and role not in ('buyer','seller'))
 for update of m,a;
 insert into public.admin_access_sessions(identity_id,user_id,session_id,expires_at)
  values(ident,p_target,p_session,now()+interval '12 hours');
end $$;
revoke all on function private.bind_workspace_member(uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.bind_workspace_member(uuid,uuid,text) to service_role;
create function public.bind_workspace_member(p_target uuid,p_session uuid,p_salt text) returns void language sql security invoker set search_path='' as $$ select private.bind_workspace_member($1,$2,$3) $$;
revoke all on function public.bind_workspace_member(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.bind_workspace_member(uuid,uuid,text) to service_role;

-- Only aggregates leave PostgreSQL. Filtering happens in each branch, before aggregation.
create function public.workspace_activity(p_from timestamptz,p_to timestamptz,p_keys text[])
returns jsonb language plpgsql stable security invoker set search_path='' set timezone='UTC' as $$
declare result jsonb;
begin
 if p_from is null or p_to is null or p_to<=p_from or p_to-p_from>interval '366 days' then raise exception 'invalid_period'; end if;
 with events as (
   select 'users' metric,created_at ts from public.profiles where 'users.view'=any(p_keys)
   union all select 'shops',created_at from public.shops where 'shops.view'=any(p_keys)
   union all select 'products',created_at from public.products where 'products.view'=any(p_keys)
   union all select 'orders',created_at from public.orders where 'support.manage'=any(p_keys)
   union all select 'payments',paid_at from public.payments where 'finance.view'=any(p_keys) and status::text='paid'
 ), grouped as (
   select metric,case when ts<p_from then 'previous' else to_char(ts,'YYYY-MM-DD') end as day,count(*) as n
   from events where ts>=p_from-(p_to-p_from) and ts<p_to group by 1,2
 ), days as (
   select day,jsonb_object_agg(metric,n) as counts from grouped group by day
 ), currencies as (
   select trim(currency) currency, count(*) as transactions, sum(amount) amount
   from public.payments where 'finance.view'=any(p_keys) and status::text='paid' and paid_at>=p_from and paid_at<p_to
   group by trim(currency)
 ), regions as (
   select upper(trim(country_code)) code,count(*) profiles,0 shops from public.profiles
     where 'users.view'=any(p_keys) and created_at>=p_from and created_at<p_to group by 1
   union all select upper(trim(country_code)),0,count(*) from public.shops
     where 'shops.view'=any(p_keys) and created_at>=p_from and created_at<p_to group by 1
 ), countries as (
   select code,sum(profiles) profiles,sum(shops) shops from regions where coalesce(code,'')<>'' group by 1
   order by sum(profiles)+sum(shops) desc,code limit 12
 )
 select jsonb_build_object('days',coalesce((select jsonb_object_agg(day,counts) from days),'{}'),
 'currencies',coalesce((select jsonb_agg(c order by c.transactions desc,c.currency) from currencies c),'[]'),
 'countries',coalesce((select jsonb_agg(c) from countries c),'[]')) into result;
 return result;
end $$;
revoke all on function public.workspace_activity(timestamptz,timestamptz,text[]) from public,anon,authenticated;
grant execute on function public.workspace_activity(timestamptz,timestamptz,text[]) to service_role;
