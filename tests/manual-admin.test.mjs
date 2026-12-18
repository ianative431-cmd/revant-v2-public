import { test } from "node:test";
import assert from "node:assert/strict";
import { manualIdentity, adminDigest, validAdminKey } from "../src/server/auth/manual-admin.mjs";
test("Manual names support accents and are distinct across first/last boundaries", () => {
  const form = new FormData();
  form.set("firstName", " AÏCHA ");
  form.set("lastName", "Abou   Ali");
  form.set("accessKey", "a".repeat(24));
  const account = manualIdentity(form);
  assert.match(account.login, /^adm:[0-9a-f]{56}$/);
  form.set("firstName", "Aïcha");
  assert.equal(manualIdentity(form).login, account.login);
  form.set("lastName", "Abou");
  form.set("firstName", "Ali Aïcha");
  assert.notEqual(manualIdentity(form).login, account.login);
  for (const k of ["", "x".repeat(23), "y".repeat(129), " ".repeat(28), "a".repeat(24) + "\n"]) {
    form.set("accessKey", k);
    assert.equal(manualIdentity(form), null);
    assert.equal(validAdminKey(k), false);
  }
});
test("Manual secrets are salted and case sensitive", async () => {
  const key = "sample-credential-for-test";
  const result = await adminDigest(key, "first");
  assert.match(result, /^[0-9a-f]{64}$/);
  assert.notEqual(result, await adminDigest(key, "second"));
  assert.notEqual(result, await adminDigest(key.toUpperCase(), "first"));
});
