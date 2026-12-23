import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("seller directory is linked, shop-only and selects approved entries", () => {
  const shop = read("src/app/compte/boutique/page.tsx");
  const page = read("src/app/compte/boutique/fournisseurs/page.tsx");
  assert.match(shop, /href="\/compte\/boutique\/fournisseurs"/);
  assert.match(page, /await requireUserWithLegalConsent\(\)/);
  assert.match(page, /await getShopByOwnerId\(supabase, user.id\)/);
  assert.match(page, /if \(!shop\) redirect\("\/boutiques\/creer"\)/);
  assert.match(page, /\.eq\("status", "approved"\)/);
  assert.match(page, /rel="noopener noreferrer"/);
  assert.doesNotMatch(page, /createSupabaseAdminClient/);
});
test("directory has no seed, requires owner review and forbids public writes", () => {
  const sql = read("supabase/migrations/20261223150000_supplier_directory.sql");
  const actions = read("src/app/admin/fournisseurs/actions.ts");
  const admin = read("src/app/admin/fournisseurs/page.tsx");
  assert.match(sql, /default 'pending'/);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /status = 'approved'/);
  assert.match(sql, /owner_id = \(select auth.uid\(\)\)/);
  assert.match(sql, /revoke all on public.supplier_directory from public, anon, authenticated/i);
  assert.doesNotMatch(sql, /insert into public.supplier_directory/i);
  assert.match(admin, /await requireSuperAdmin\(\)/);
  assert.equal((actions.match(/await requireSuperAdmin\(\)/g) || []).length, 2);
  assert.match(actions, /status: "pending"/);
  assert.match(actions, /\.eq\("status", currentStatus\)/);
  assert.match(actions, /formData.get\("reviewed"\) !== "yes"/);
});
