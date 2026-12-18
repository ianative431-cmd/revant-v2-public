import test from "node:test";
import assert from "node:assert/strict";
import {
  ownerPassword,
  readOwnerCredentials,
  recoveryInput,
  ownerProof,
  matchesOwnerProof,
} from "../src/server/auth/owner-credentials.mjs";
import { shouldBlockDeploymentPath } from "../src/server/deployment-surface.mjs";
test("the private activation path is unavailable on shared public and staff hosts", () => {
  for (const mode of ["marketplace", "admin-private"])
    assert.equal(shouldBlockDeploymentPath(mode, "/revant-maitre/activation"), true);
  assert.equal(shouldBlockDeploymentPath("super-admin-private", "/revant-maitre/activation"), false);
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
test("only the configured Supabase recovery link or an email code is accepted", () => {
  const base = "https://example.test",
    token = "a".repeat(64);
  const url = base + "/auth/v1/verify?type=recovery&token=" + token;
  assert.equal(recoveryInput(url, base, "owner@example.test").token_hash, token);
  for (const bad of [
    url.replace("example", "other"),
    url.replace("recovery", "signup"),
    url.replace("https", "http"),
    "123",
    url.replace("verify", "redirect"),
  ])
    assert.equal(recoveryInput(bad, base, "a"), null);
  assert.equal(recoveryInput("123456", base, "owner@example.test").email, "owner@example.test");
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

test("accepts copied Gmail links without relaxing origin or recovery type checks", () => {
  const origin = "https://example.test";
  const token = "f".repeat(64);
  const url = origin + "/auth/v1/verify?token=" + token + "&type=recovery";
  const wrap = (value) => "https://www.google.com/url?q=" + encodeURIComponent(value) + "&source=gmail";
  const parse = (value) => recoveryInput(value, origin, "user@example.test");
  assert.equal(parse(wrap(url)).token_hash, token);
  assert.equal(parse(url.replace("&", "&amp;")).token_hash, token);
  for (const bad of [
    wrap(url.replace("example.test", "example.test.evil.test")),
    wrap(url.replace("recovery", "signup")),
    url + "&token=" + token,
    url + "&type=recovery",
    wrap(wrap(url)),
  ])
    assert.equal(parse(bad), null);
});
