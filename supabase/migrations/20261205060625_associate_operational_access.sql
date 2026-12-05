-- Give the key-bound Admin broad operational access without exposing financial or high-sensitivity control surfaces.
-- Finance, payouts, KYC, audit logs, and global settings remain Super Admin-only.
delete from public.role_permissions rp
using public.permissions p
where rp.permission_id=p.id
  and rp.role='associate'::public.user_role
  and p.key in ('finance.view','finance.manage','payouts.manage','kyc.manage','audit.view','settings.manage');

insert into public.role_permissions(role,permission_id)
select 'associate'::public.user_role,p.id
from public.permissions p
where p.key in (
  'users.view','users.manage',
  'products.view','products.manage',
  'shops.view','shops.manage',
  'catalog.manage','support.manage','whatsapp.manage','marketing.manage'
)
on conflict do nothing;
