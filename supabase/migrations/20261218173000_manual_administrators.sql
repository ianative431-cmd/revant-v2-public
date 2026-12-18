-- Manual accounts are provisioned only by the server after owner proof.
-- Keep the existing identity table, session guard and withdrawal lock.
create function private.manage_manual_administrator(
 p_actor uuid, p_target uuid, p_operation text, p_label text,
 p_login text, p_salt text, p_digest text
) returns void language plpgsql security definer set search_path = '' as $$
declare identity_id_locked uuid;
begin
 if p_actor is null or p_actor=p_target or not exists(
   select 1 from public.user_roles where user_id=p_actor and role='super_admin'
 ) then raise exception 'forbidden'; end if;
 perform 1 from auth.users where id=p_target
   and raw_app_meta_data->>'revant_manual_admin'='true'
   and email like '%@admin.revant.invalid' for update;
 if not found or exists(select 1 from public.user_roles where user_id=p_target and role not in ('buyer','admin'))
 then raise exception 'invalid target'; end if;
 select id into identity_id_locked from public.admin_access_identities
   where user_id=p_target and username_normalized like 'adm:%' for update;
 if p_operation='create' and identity_id_locked is null and p_login ~ '^adm:[0-9a-f]{56}$' then
   insert into public.profiles(id,display_name,first_name,last_name)
   values(p_target,replace(p_label,' · ',' '),split_part(p_label,' · ',2),split_part(p_label,' · ',1))
   on conflict (id) do update set display_name=excluded.display_name,first_name=excluded.first_name,last_name=excluded.last_name;
   insert into public.admin_access_identities(user_id,username,username_normalized,access_key_salt,access_key_digest,created_by,updated_by)
   values(p_target,p_label,p_login,p_salt,p_digest,p_actor,p_actor);
   insert into public.user_roles(user_id,role) values(p_target,'admin');
 elsif identity_id_locked is not null and p_operation='rotate' then
   update public.admin_access_identities set access_key_salt=p_salt, access_key_digest=p_digest,
     active=true,revoked_at=null,updated_by=p_actor,updated_at=now() where id=identity_id_locked;
   insert into public.user_roles(user_id,role) values(p_target,'admin') on conflict do nothing;
 elsif identity_id_locked is not null and p_operation='revoke' then
   update public.admin_access_identities set active=false,revoked_at=now(),updated_by=p_actor,updated_at=now() where id=identity_id_locked;
   delete from public.user_roles where user_id=p_target and role='admin';
   delete from public.admin_user_permission_overrides where user_id=p_target;
 else raise exception 'invalid operation'; end if;
 update public.admin_access_sessions set revoked_at=now() where user_id=p_target and revoked_at is null;
 insert into public.admin_actions(admin_id,action,target_type,target_id,reason)
 values(p_actor,'manual_admin_'||p_operation,'user',p_target,'Gestion des accès administrateur');
end $$;
revoke all on function private.manage_manual_administrator(uuid,uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function private.manage_manual_administrator(uuid,uuid,text,text,text,text,text) to service_role;
create function public.manage_manual_administrator(
 p_actor uuid, p_target uuid, p_operation text, p_label text,
 p_login text, p_salt text, p_digest text
) returns void language sql security invoker set search_path = '' as $$ select private.manage_manual_administrator($1,$2,$3,$4,$5,$6,$7) $$;
revoke all on function public.manage_manual_administrator(uuid,uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.manage_manual_administrator(uuid,uuid,text,text,text,text,text) to service_role;

-- Serialize session creation with key rotation, including a simultaneous login.
create function private.bind_manual_administrator(p_target uuid,p_session uuid,p_salt text)
returns void language plpgsql security definer set search_path = '' as $$
declare identity_id_locked uuid;
begin
 select id into strict identity_id_locked from public.admin_access_identities
 where user_id=p_target and active and username_normalized like 'adm:%' and access_key_salt=p_salt for update;
 if not exists(select 1 from public.user_roles where user_id=p_target and role='admin')
 or exists(select 1 from public.user_roles where user_id=p_target and role='super_admin')
 or not exists(select 1 from public.profiles where id=p_target and is_suspended is false)
 or not exists(select 1 from auth.sessions where id=p_session and user_id=p_target)
 then raise exception 'forbidden'; end if;
 insert into public.admin_access_sessions(identity_id,user_id,session_id,expires_at)
 values(identity_id_locked,p_target,p_session,now()+interval '12 hours');
end $$;
revoke all on function private.bind_manual_administrator(uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.bind_manual_administrator(uuid,uuid,text) to service_role;
create function public.bind_manual_administrator(p_target uuid,p_session uuid,p_salt text)
returns void language sql security invoker set search_path = '' as $$ select private.bind_manual_administrator($1,$2,$3) $$;
revoke all on function public.bind_manual_administrator(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.bind_manual_administrator(uuid,uuid,text) to service_role;
