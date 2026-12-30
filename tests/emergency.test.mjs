import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { shouldBlockDeploymentPath } from "../src/server/deployment-surface.mjs";

function load(name, imports, globals = {}) {
  const exports = {};
  const source = readFileSync(new URL("../src/" + name + ".ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  runInNewContext(js, { exports, require: key => imports[key], Response, URL, AbortSignal, ...globals });
  return exports;
}

test("the second factor belongs only to the two private surfaces", () => {
  for (const mode of ["marketplace","admin-private","super-admin-private"]) {
    assert.equal(shouldBlockDeploymentPath(mode, "/verification-admin"), mode === "marketplace");
  }
});

test("the emergency proof is bound to an actor, a session and a recent verified TOTP", async () => {
  const now = 1800000000;
  const claims = { sub: "a", session_id: "s", aal: "aal2", amr: [] };
  const { recentMfa } = load("server/security/recent-mfa", {
    "@/lib/supabase/server": { createSupabaseServerClient: () => ({
      auth: { getClaims: () => ({ data: { claims } }) },
    }) },
  }, { Date: { now: () => now * 1000 } });
  for (const method of ["totp","mfa/totp"]) {
    for (const age of [-1,0,299,300,301]) {
      claims.amr = [{ method, timestamp: now - age }];
      assert.equal(await recentMfa("a"), age >= 0 && age < 300 ? "s" : null);
      assert.equal(await recentMfa("b"), null);
    }
  }
  claims.amr = [{ method:"password",timestamp:now }];
  assert.equal(await recentMfa("a"), null);
  claims.amr = [{ method:"totp",timestamp:now }];
  claims.aal = "aal1";
  assert.equal(await recentMfa("a"), null);
});

function fixture() {
  const calls = [];
  const state = { role: true, permission: true, proof: "session", allowed: true, gate: "stopped" };
  const { POST } = load("app/api/admin/urgence/route", {
    "@/server/auth/roles": {
      requireSuperAdmin() {
        if (!state.role) throw new Error("protected");
        return { id: "owner" };
      },
      hasPermission: key => key === "audit.view" && state.permission,
    },
    "@/server/security/recent-mfa": { recentMfa: () => state.proof },
    "@/server/security/rate-limit": { checkRateLimit: () => state.allowed },
    "@/server/security/gate": { accessState: () => state.gate },
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => ({
      rpc(name, params) {
        calls.push([name,{...params}]);
        if (state.timeout) throw new Error("indeterminate");
        return { data: "id" };
      },
    }) },
  });
  const post = (headers = {}) => POST(new Request("https://private.invalid/api/admin/urgence", {
    method: "POST", body: '{"p_actor":"forged","p_session":"forged"}',
    headers: { host: "private.invalid", origin: "https://private.invalid", "x-revant-action": "stop", ...headers },
  }));
  return { calls, post, state };
}

test("reject CSRF, non-owner, missing permission, stale MFA and throttled requests", async () => {
  const { calls, post, state } = fixture();
  for (const headers of [{origin:""}, {origin:"https://foreign.invalid"}, {"sec-fetch-site":"cross-site"}, {"x-revant-action":""}]) {
    assert.equal((await post(headers)).status, 403);
  }
  state.role = false;
  await assert.rejects(post(), /protected/);
  state.role = true;
  state.permission = false;
  assert.equal((await post()).status, 403);
  state.permission = true;
  state.proof = null;
  assert.equal((await post()).status, 403);
  state.proof = "session";
  state.allowed = false;
  assert.equal((await post()).status, 429);
  assert.equal(calls.length, 0);
});

test("only report a stop confirmed by an independent read, including after a timeout", async () => {
  const { calls, post, state } = fixture();
  assert.equal((await post()).status, 200);
  assert.deepEqual(calls, [["revant_emergency_stop", { p_actor: "owner", p_session: "session" }]]);
  state.gate = "open";
  assert.equal((await post()).status, 503);
  state.timeout = true;
  state.gate = "unknown";
  assert.equal((await post()).status, 503);
  state.gate = "stopped";
  assert.equal((await post()).status, 200);
  assert.equal(calls.length,4);
});

test("gate only accepts explicit success, without cache, redirect or unbounded requests", async () => {
  for (const value of ["open","stopped","other",null,false,[],{},"timeout"]) {
    const { accessState } = load("server/security/gate", {
      "@/lib/env": { env: { supabaseUrl: () => "https://example.invalid", supabaseAnonKey: () => "test" } },
    }, { fetch: (_, options) => {
      assert.equal(options.cache, "no-store");
      assert.equal(options.redirect, "error");
      assert.ok(options.signal);
      if (value === "timeout") throw new Error();
      return Response.json(value);
    } });
    assert.equal(await accessState(), ["open","stopped"].includes(value) ? value : "unknown");
  }
});

test("decoys use a fixed set and record only a category", async () => {
  const calls = [];
  const { isDecoy, recordSignal } = load("server/security/signals", {
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => ({
      rpc(name, args) { calls.push([name, {...args}]); return { error: null }; },
    }) },
  });
  for (const path of ["/wp-admin","/wp-login.php","/phpMyAdmin/","/administrator","/admin-login"]) {
    assert.equal(isDecoy(path), true);
  }
  for (const path of ["/admin","/admin-connexion","/admin/securite"]) assert.equal(isDecoy(path), false);
  assert.equal(await recordSignal("decoy"), true);
  assert.deepEqual(calls, [["revant_security_signal",{ p_kind:"decoy" }]]);
});

test("MFA verifies only an owned factor and never enrolls over a verified one", async () => {
  const factors = [{ id: "known", status: "verified", factor_type: "totp" },
    { id: "pending", status: "unverified", factor_type: "totp" }];
  const calls = [];
  const mfa = {
    listFactors: () => ({ data: { all: factors } }),
    challengeAndVerify: args => { calls.push(args.factorId); return {data:{user:{id:"admin"}}}; },
  };
  const { prepareFactor, verifyFactor } = load("app/verification-admin/actions", {
    "next/navigation": { redirect: path => { throw new Error(path); } },
    "@/lib/supabase/server": { createSupabaseServerClient: () => ({auth: { mfa }}) },
    "@/server/auth/roles": { requireAdminForMfa: () => ({ id: "admin" }) },
    "@/server/security/rate-limit": { checkRateLimit: () => true },
  });
  assert.ok((await prepareFactor()).error);
  const form = new FormData();
  form.set("code","123456");
  for (const id of ["other","pending"]) {
    form.set("factorId",id);
    assert.ok((await verifyFactor({},form)).error);
  }
  form.set("factorId","known");
  form.set("purpose","emergency");
  await assert.rejects(verifyFactor({},form), /\/admin\/securite/);
  assert.deepEqual(calls, ["known"]);
});
