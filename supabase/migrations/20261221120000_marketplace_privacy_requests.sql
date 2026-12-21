-- A request starts a manual erasure procedure. No account or file is erased here.
begin;
create table public.privacy_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null unique references auth.users(id) on delete cascade,
 status text not null default 'requested' check(status in ('requested','reviewing')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id) on delete set null
);
alter table public.privacy_requests enable row level security;
revoke all on public.privacy_requests from public,anon,authenticated,service_role;
grant select,update(status,reviewed_by,reviewed_at) on public.privacy_requests to service_role;
create index privacy_requests_queue on public.privacy_requests(created_at);
create index privacy_requests_reviewer on public.privacy_requests(reviewed_by);

-- Always resolve the subject from the current session. A review and a withdrawal
-- cannot both win. Completed requests disappear when the Auth account is removed.
create function public.customer_privacy_request(p_action text,p_request uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 subject uuid := auth.uid();
 current_request public.privacy_requests%rowtype;
begin
 if subject is null or p_action is null or p_action not in ('status','request','cancel') then
  raise exception 'invalid_request';
 end if;
 if exists(select 1 from public.user_roles where user_id=subject and role::text not in ('buyer','seller'))
   or public.current_user_is_admin_team_member() is distinct from false then
  return jsonb_build_object('status','staff');
 end if;
 if p_action='request' then
   insert into public.privacy_requests(user_id) values(subject) on conflict (user_id) do nothing;
 elsif p_action='cancel' then
   delete from public.privacy_requests where user_id=subject and id=p_request and status='requested';
   if found then return jsonb_build_object('status','cancelled'); end if;
 end if;
 select * into current_request from public.privacy_requests where user_id=subject;
 if not found then return jsonb_build_object('status','none'); end if;
 return jsonb_build_object('id',current_request.id,'status',current_request.status,'created_at',current_request.created_at,
                           'reviewed_at',current_request.reviewed_at);
end;
$$;
revoke all on function public.customer_privacy_request(text,uuid) from public,anon;
grant execute on function public.customer_privacy_request(text,uuid) to authenticated;
commit;
