import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261130200000_shop_certification_admin_controls.sql", import.meta.url), "utf8");

test("shop certification RPCs require a trusted Super Admin session", () => {
  assert.equal((migration.match(/private\.is_current_super_admin_device_trusted\(\)/g) ?? []).length, 2);
  assert.match(migration, /role = 'super_admin'/);
});

test("shop certification is per shop and uses the blue certification badge", () => {
  assert.match(migration, /p_shop_id, 'shop'::public\.certification_type, 'approved'::public\.certification_status/);
  assert.match(migration, /'Boutique certifiée', '#2563EB'/);
  assert.match(migration, /on conflict \(shop_id, type\) do update/);
  assert.match(migration, /'revoked'::public\.certification_status/);
});

test("professional status is stored independently from Premium", () => {
  assert.match(migration, /set is_pro = p_is_pro/);
  assert.doesNotMatch(migration, /set is_premium\s*=/);
});

test("both decisions are auditable and require an administrative reason", () => {
  assert.equal((migration.match(/insert into public\.audit_logs/g) ?? []).length, 2);
  assert.equal((migration.match(/insert into public\.admin_actions/g) ?? []).length, 2);
  assert.match(migration, /char_length\(trim\(p_note\)\) not between 5 and 500/);
});
