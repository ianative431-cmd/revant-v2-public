-- Demandes d'inscription vendeur par téléphone. Accès serveur (service_role) uniquement.
create table public.seller_signup_requests (
  id uuid primary key default gen_random_uuid(),
  phone text not null check (phone ~ '^\+227[0-9]{8}$'),
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name text not null check (char_length(last_name) between 1 and 60),
  legal_consent jsonb not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  user_id uuid references auth.users(id) on delete cascade,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index seller_signup_requests_open_phone on public.seller_signup_requests (phone) where status in ('pending','approved');
alter table public.seller_signup_requests enable row level security;
revoke all on public.seller_signup_requests from anon, authenticated;
grant select, insert, update on public.seller_signup_requests to service_role;
