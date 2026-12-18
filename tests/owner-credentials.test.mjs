import test from "node:test";
import assert from "node:assert/strict";
import {
  ownerPassword,
  readOwnerCredentials,
  ownerProof,
  matchesOwnerProof,
} from "../src/server/auth/owner-credentials.mjs";
import { shouldBlockDeploymentPath } from "../src/server/deployment-surface.mjs";
test("Google enrollment is private and email recovery remains closed", () => {
  for (const mode of ["marketplace", "admin-private", "super-admin-private"]) {
    for (const prefix of ["/revant-maitre", "/super-admin-connexion"]) {
      for (const path of ["/session", "/activation", "/activation/google"])
        assert.equal(shouldBlockDeploymentPath(mode, prefix + path), mode !== "super-admin-private");
      assert.equal(shouldBlockDeploymentPath(mode, prefix + "/reinitialiser-cle"), true);
    }
  }
});
test("credentials bind both names, salt and exact key", async () => {
  const form = new FormData();
  form.set("firstName", "  Test  ");
  form.set("lastName", "Échantillon");
  form.set("accessKey", "fixture".repeat(5));
  const c = readOwnerCredentials(form);
  const expected = await ownerPassword(c, "salt");
  assert.equal(await ownerPassword({ ...c, first: "TEST" }, "salt"), expected);
  for (const field of ["first", "last", "key"])
    assert.notEqual(await ownerPassword({ ...c, [field]: c[field] + "s" }, "salt"), expected);
  assert.notEqual(await ownerPassword(c, "other"), expected);
  form.delete("lastName");
  assert.equal(readOwnerCredentials(form), null);
  form.set("lastName", "Nom");
  form.set("accessKey", "short");
  assert.equal(readOwnerCredentials(form), null);
});
test("an owner proof is bound to the account, credential version, session and expiration", () => {
  const args = ["test secret", "owner", "session", "version"];
  const expires = Date.now() + 60000;
  const token = expires + "." + ownerProof(...args, expires);
  assert.ok(matchesOwnerProof(token, ...args));
  for (const i of args.keys())
    assert.equal(matchesOwnerProof(token, ...args.map((v, j) => (i === j ? "other" : v))), false);
  assert.equal(matchesOwnerProof(token, ...args, expires), false);
  assert.equal(matchesOwnerProof("", ...args), false);
});
