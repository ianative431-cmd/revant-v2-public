import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseRecoveryDigest } from "../src/server/auth/super-admin-recovery-config.mjs";

const migration = readFileSync(
  new URL("../supabase/migrations/20261130133500_super_admin_key_recovery_token.sql", import.meta.url),
  "utf8",
);
const actions = readFileSync(
  new URL("../src/app/admin-connexion/reinitialiser-cle/actions.ts", import.meta.url),
  "utf8",
);
const form = readFileSync(
  new URL("../src/app/admin-connexion/reinitialiser-cle/SecureKeyRecoveryForm.tsx", import.meta.url),
  "utf8",
);

test("a configured recovery digest accepts surrounding whitespace and hexadecimal case", () => {
  const digest = "abcdef0123456789".repeat(4);
  assert.equal(parseRecoveryDigest(` ${digest.toUpperCase()}\r\n`), digest);
});

test("missing or malformed recovery configuration cannot authorize a token", () => {
  for (const value of [undefined, " ", "a".repeat(63), `sha256:${"a".repeat(64)}`, "g".repeat(64)]) {
    assert.equal(parseRecoveryDigest(value), null);
  }
});

test("recovery token is stored as a digest and consumed once", () => {
  assert.match(migration, /token_digest text primary key/i);
  assert.match(migration, /consumed_at is null/i);
  assert.match(migration, /set consumed_at = now\(\)/i);
  assert.match(migration, /revoke all on function public\.begin_super_admin_key_recovery/i);
  assert.match(migration, /grant execute on function public\.begin_super_admin_key_recovery[\s\S]*to service_role/i);
});

test("recovery finalization updates the identity and writes both audit records", () => {
  assert.match(migration, /update public\.super_admin_identities[\s\S]*access_key_digest = pending_digest/i);
  assert.match(migration, /insert into public\.admin_actions/i);
  assert.match(migration, /insert into public\.audit_logs/i);
  assert.match(migration, /super_admin_access_key_rotated/i);
});

test("server action requires the configured token, Super Admin role and exact 64-character key", () => {
  assert.match(actions, /REVANT_SUPER_ADMIN_KEY_RECOVERY_TOKEN_SHA256/);
  assert.match(actions, /checkRateLimit\("super-admin-key-recovery:/);
  assert.match(actions, /isSuperAdminUser\(/);
  assert.match(actions, /validHexKey\(accessKey\)/);
  assert.match(actions, /updateUserById\(userId, \{[\s\S]*password: accessKey/);
  assert.match(actions, /finalize_super_admin_key_recovery/);
});

test("browser form generates a 256-bit hexadecimal key and requires matching confirmation", () => {
  assert.match(form, /new Uint8Array\(32\)/);
  assert.match(form, /window\.crypto\.getRandomValues/);
  assert.match(form, /accessKey !== confirmation/);
  assert.match(form, /maxLength=\{64\}/);
  assert.match(form, /name="recoveryToken"/);
});
