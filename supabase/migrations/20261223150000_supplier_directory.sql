-- Directory is empty on launch. The owner must create and approve each entry.
create table public.supplier_directory (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  category text not null check (char_length(trim(category)) between 2 and 80),
  description text not null check (char_length(trim(description)) between 2 and 500),
  url text not null unique check (url ~ '^https://[^[:space:]]+$' and char_length(url) <= 2048),
  whatsapp text null check (whatsapp is null or whatsapp ~ '^\+[1-9][0-9]{6,14}$'),
  audit text not null check (char_length(trim(audit)) between 2 and 500),
  delivery text not null check (char_length(trim(delivery)) between 2 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_by uuid not null references auth.users(id),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint supplier_review_required check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or
    (status <> 'pending' and reviewed_by is not null and reviewed_at is not null)
  )
);
alter table public.supplier_directory enable row level security;
revoke all on public.supplier_directory from public, anon, authenticated;
grant select (id, name, category, description, url, audit, delivery, status) on public.supplier_directory to authenticated;
grant select, insert, update on public.supplier_directory to service_role;
create policy supplier_directory_seller_read on public.supplier_directory
  for select to authenticated
  using (
    status = 'approved'
    and exists (select 1 from public.shops where owner_id = (select auth.uid()))
  );
