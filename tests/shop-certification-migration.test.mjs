import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261130200000_shop_certification_admin_controls.sql", import.meta.url), "utf8");

test("seller must explicitly request shop certification", () => {
  assert.match(migration, /private\.submit_shop_certification_request\(\)/);
  assert.match(migration, /certification_already_pending/);
  assert.match(migration, /seller_kyc_required/);
});

test("automatic certification checks verified identity, phone, shop completeness and active products", () => {
  assert.match(migration, /v_phone_verified/);
  assert.match(migration, /v_has_active_product/);
  assert.match(migration, /v_shop\.status <> 'active'/);
  assert.match(migration, /'decision_mode', 'automatic'/);
  assert.match(migration, /'manual_review'/);
});

test("automatic certification is per shop and uses the blue badge", () => {
  assert.match(migration, /'shop'::public\.certification_type/);
  assert.match(migration, /'approved'::public\.certification_status/);
  assert.match(migration, /'Boutique certifiée'/);
  assert.match(migration, /'#2563EB'/);
  assert.match(migration, /on conflict \(shop_id, type\) do update/);
});

test("manual decisions require a trusted Super Admin session and a pending request", () => {
  assert.match(migration, /private\.is_current_super_admin_device_trusted\(\)/);
  assert.match(migration, /role = 'super_admin'/);
  assert.match(migration, /certification_request_not_found/);
  assert.match(migration, /'reject'::public\.audit_action/);
});

test("professional status and paid Premium are not modified by certification", () => {
  assert.doesNotMatch(migration, /set is_pro\s*=/);
  assert.doesNotMatch(migration, /set is_premium\s*=/);
});

test("manual decisions are auditable and require an administrative reason", () => {
  assert.match(migration, /insert into public\.audit_logs/);
  assert.match(migration, /insert into public\.admin_actions/);
  assert.match(migration, /char_length\(trim\(p_note\)\) not between 5 and 500/);
});
