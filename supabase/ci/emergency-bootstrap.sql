-- Disposable test database only
create role anon;
create role authenticated;
create role service_role;
create role authenticator;
create schema auth;
create schema storage;
create table storage.objects (id int);
alter table storage.objects enable row level security;
create policy fixture on storage.objects for all using (true);
grant usage on schema storage to anon, authenticated;
grant select on storage.objects to anon, authenticated;
insert into storage.objects values(1);
create table public.user_roles(user_id uuid, role text);
create table public.profiles(id uuid primary key, is_suspended boolean);
create table auth.sessions(id uuid primary key, user_id uuid, aal text, created_at timestamptz default now());
create table public.admin_access_sessions(revoked_at timestamptz);
insert into public.admin_access_sessions values(null);
insert into public.profiles values ('10000000-0000-4000-8000-000000000001',false);
insert into public.user_roles values ('10000000-0000-4000-8000-000000000001','super_admin');
insert into auth.sessions(id,user_id,aal) values
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','aal2'),
  ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','aal1');
create table public.notifications(id int);
alter table public.notifications enable row level security;
create policy fixture on public.notifications for select using (true);
grant select on public.notifications to authenticated;
insert into public.notifications values (1);
