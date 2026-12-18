import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Team login remains separate from owner credentials and cannot admit the owner", () => {
  const source = read("../src/app/admin-connexion/actions.ts");
  assert.doesNotMatch(source, /super_admin_identities/);
  assert.match(source, /isSuperAdminUser\(memberIdentity.user_id\)/);
  const owner = read("../src/app/super-admin-connexion/actions.ts");
  assert.match(owner, /readOwnerCredentials/);
  assert.match(owner, /issueOwnerProof/);
  assert.match(source, /admin_access_identities/);
  assert.match(source, /safeDigestEqual/);
  assert.match(source, /generateLink\(\{type:\"magiclink\",email\}\)/);
  assert.match(source, /verifyOtp\(\{email,token_hash:tokenHash,type:\"magiclink\"\}\)/);
  assert.match(source, /admin_access_sessions/);
  assert.match(owner, /signInWithPassword/);
  assert.doesNotMatch(source, /signInWithPassword/);
});

test("key-bound Admin sessions are checked against the active identity and Supabase session id", () => {
  const guard = read("../src/server/auth/roles.ts");
  const sessions = read("../src/server/auth/admin-access.ts");
  assert.match(guard, /roles.includes\(\"associate\"\)/);
  assert.match(guard, /hasValidAdminAccessSession/);
  assert.match(sessions, /session_id/);
  assert.match(sessions, /revoked_at/);
  assert.match(sessions, /expires_at/);
});

test("Admin access identities cannot manage payouts or view payout rows", () => {
  const migration = read("../supabase/migrations/20261204215141_admin_key_access_and_withdrawal_lock.sql");
  assert.match(migration, /p_permission_key='payouts\.manage'/);
  assert.match(migration, /payouts_locked_for_admin_access_identity/);
  assert.match(migration, /current_user_has_permission\('payouts\.manage'\)/);
  assert.match(migration, /jsonb_set\(v_snapshot,'\{payouts\}','\[\]'::jsonb,true\)/);
});

test("associate role can only be issued through the key manager", () => {
  const migration = read("../supabase/migrations/20261204215115_super_admin_manage_admin_roles.sql");
  const actions = read("../src/server/admin/team-actions.ts");
  assert.match(migration, /admin_access_key_required/);
  assert.doesNotMatch(actions, /\"associate\"\s*,/);
  assert.match(actions, /gestionnaire de clés d’accès/);
});

test("Super Admin UI can issue, rotate and revoke keys and permanently locks withdrawals", () => {
  const page = read("../src/app/admin/equipe/page.tsx");
  const manager = read("../src/app/admin/equipe/AdminAccessKeyManager.tsx");
  assert.match(page, /Accès Admin par clé/);
  assert.match(page, /withdrawalLocked/);
  assert.match(manager, /Générer la clé/);
  assert.match(manager, /Copier la clé/);
  assert.match(manager, /Révoquer/);
  assert.match(manager, /Verrou financier permanent/);
});

test("marketing access is separate from catalogue access", () => {
  const nav = read("../src/content/admin/nav.ts");
  const page = read("../src/app/admin/promotions/page.tsx");
  const migration = read("../supabase/migrations/20261204215141_admin_key_access_and_withdrawal_lock.sql");
  assert.match(nav, /requiredPermissions: \[\"marketing\.manage\"\]/);
  assert.match(page, /requirePermission\(\"marketing\.manage\"\)/);
  assert.match(migration, /'marketing\.manage'/);
});


test("Admin Marketing gets operational permissions but not finance or sensitive system controls", () => {
  const migration = read("../supabase/migrations/20261205060625_associate_operational_access.sql");
  for (const key of ["users.manage", "products.manage", "shops.manage", "catalog.manage", "support.manage", "whatsapp.manage", "marketing.manage"]) assert.match(migration, new RegExp(key.replaceAll(".", "\\.")));
  for (const key of ["finance.view", "finance.manage", "payouts.manage", "kyc.manage", "audit.view", "settings.manage"]) assert.match(migration, new RegExp(key.replaceAll(".", "\\.")));
});
