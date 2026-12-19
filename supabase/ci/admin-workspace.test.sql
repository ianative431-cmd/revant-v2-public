-- Run only on the disposable admin-team PostgreSQL fixture, after admin-team.test.sql.
-- The fixture starts with the regular admin-team migrations but no manual accounts.
alter type public.user_role add value if not exists 'buyer';
alter type public.user_role add value if not exists 'seller';
begin;
alter table auth.users add column raw_app_meta_data jsonb;
create table auth.sessions(id uuid primary key, user_id uuid);
alter table public.profiles add column first_name text,add column last_name text,
 add column display_name text,add column created_at timestamptz default now(),add column country_code text;
create table public.shops(country_code text,created_at timestamptz);
create table public.orders(created_at timestamptz);
create table public.products(created_at timestamptz);
create table public.payments(paid_at timestamptz,status text,currency text,amount numeric);
grant select on public.shops,public.orders,public.products,public.payments,public.profiles to service_role;
\ir ../migrations/20261218173000_manual_administrators.sql
\ir ../migrations/20261218222000_admin_workspaces.sql

insert into public.payments values(now(),'paid','USD',10),(now(),'paid','XOF',6000),(now(),'failed','EUR',50);
insert into public.shops values('NE',now());
do $test$
declare
 root uuid=gen_random_uuid(); boss uuid=gen_random_uuid(); second_boss uuid=gen_random_uuid();
 member_id uuid=gen_random_uuid(); sid uuid=gen_random_uuid(); summary jsonb;
begin
 insert into auth.users(id,email,raw_app_meta_data) values
 (root,'owner@example.test','{}'),(boss,'a@admin.revant.invalid','{"revant_manual_admin":true}'),
 (second_boss,'b@admin.revant.invalid','{"revant_manual_admin":true}'),
 (member_id,'c@admin.revant.invalid','{"revant_manual_member":true}');
 insert into auth.sessions values(sid,member_id);
 insert into public.user_roles values(root,'super_admin');
 perform public.configure_admin_workspace(root,boss,'create','Test · A','adm:'||repeat('a',56),repeat('b',48),repeat('c',64),
   array['finance','communication'],array['team.manage','shops.view','marketing.manage','products.view','messages.view','finance.view']);
 perform public.configure_admin_workspace(root,second_boss,'create','Test · B','adm:'||repeat('b',56),repeat('b',48),repeat('c',64),
   array['finance'],array['finance.view','team.manage','shops.view']);
 perform set_config('request.jwt.claim.sub',boss::text,true);
 if not public.current_user_has_permission('messages.view') or not public.current_user_has_permission('finance.view')
   or public.current_user_has_permission('payouts.manage') or public.current_user_has_permission('support.manage')
   then raise exception 'incorrect combined permissions'; end if;
 begin
   perform public.manage_workspace_member(boss,boss,member_id,'create',null,null,null,null,array['finance.view']);
   raise exception 'finance must not be delegable';
 exception when raise_exception then if sqlerrm<>'invalid_scope' then raise;end if; end;
 perform public.manage_workspace_member(boss,boss,member_id,'create','Test · C','adm:'||repeat('c',56),repeat('d',48),repeat('e',64),array['marketing.manage']);
 perform public.bind_workspace_member(member_id,sid,repeat('d',48));
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 if public.current_user_permission_keys()<>array['marketing.manage'] then raise exception 'member received extra permissions'; end if;
 begin
   perform public.manage_workspace_member(second_boss,second_boss,member_id,'update',null,null,null,null,array['shops.view']);
   raise exception 'cross-team edit accepted';
 exception when raise_exception then if sqlerrm<>'invalid_member' then raise;end if; end;
 perform public.manage_workspace_member(root,boss,member_id,'suspend',null,null,null,null,array[]::text[]);
 if public.current_user_is_admin_team_member() or exists(select 1 from public.admin_access_sessions where session_id=sid and revoked_at is null)
 then raise exception 'suspended session still active'; end if;
 perform public.manage_workspace_member(root,boss,member_id,'update',null,null,null,null,array['marketing.manage']);
 perform public.configure_admin_workspace(root,boss,'roles',null,null,null,null,array['finance'],array['team.manage','finance.view','shops.view']);
 if public.current_user_has_permission('marketing.manage') then raise exception 'delegation survived scope reduction'; end if;
 summary=public.workspace_activity(now()-interval '7 days',now()+interval '1 second',array['shops.view']);
 if summary->'currencies'<>'[]'::jsonb or (summary->'countries'->0->>'shops')::int<>1 then raise exception 'unscoped activity';end if;
 summary=public.workspace_activity(now()-interval '7 days',now()+interval '1 second',array['finance.view']);
 if jsonb_array_length(summary->'currencies')<>2 then raise exception 'currency grouping'; end if;
 if has_function_privilege('authenticated','public.workspace_activity(timestamptz,timestamptz,text[])','execute')
 or has_function_privilege('anon','public.manage_workspace_member(uuid,uuid,uuid,text,text,text,text,text,text[])','execute')
 then raise exception 'service functions must remain private';end if;
end $test$;
rollback;
