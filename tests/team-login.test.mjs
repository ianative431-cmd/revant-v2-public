import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as ssr from "@supabase/ssr";
import * as sdk from "@supabase/supabase-js";
import * as crypto from "node:crypto";
import * as net from "node:net";
import * as manual from "../src/server/auth/manual-admin.mjs";

// Exercise the real Auth and PostgREST clients with in-memory HTTP responses.
const compiled = new Map();
function load(name, imports, globals = {}) {
  if (!compiled.has(name)) {
    const src = readFileSync(new URL("../src/" + name + ".ts", import.meta.url), "utf8");
    compiled.set(name, ts.transpileModule(src, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText);
  }
  const exports = {};
  runInNewContext(compiled.get(name), {
    exports, require: (key) => imports[key], Buffer, AbortSignal, Request, ...globals,
  });
  return exports;
}

const key = "local-test-only-access-key";
const digest = await manual.adminDigest(key, "test-salt");
const userId = "79d230ae-766d-4f22-8dca-6a589fb0b73f";
const sessionId = "84f9264a-78a4-4e41-84f0-d769349286c0";
const jwt = "header." + Buffer.from(JSON.stringify({ session_id: sessionId })).toString("base64url") + ".test";

function fixture({ member = false, marketing = false, roles, suspended = false, fail, limited = false, cancelAt,
  salt = "test-salt", storedDigest = digest } = {}) {
  const calls = [];
  const writes = [];
  const controller = new AbortController();
  const form = new FormData();
  form.set("accessScope", "admin");
  form.set("accessKey", marketing ? "d".repeat(64) : key);
  if (marketing) form.set("username", "Marketing");
  else {
    form.set("lastName", "Exemple");
    form.set("firstName", "Aïcha");
  }
  const user = {
    id: userId, email: "test@admin.revant.invalid", email_confirmed_at: "2025-01-01",
    app_metadata: member ? { revant_manual_member: true } : { revant_manual_admin: true },
  };
  const imports = {
    "@supabase/ssr": ssr, "@supabase/supabase-js": sdk, "node:crypto": crypto, "node:net": net,
    "@/server/auth/manual-admin.mjs": manual,
    "next/headers": {
      headers: async () => new Headers({ "x-forwarded-for": "192.0.2.10" }),
      cookies: async () => ({ getAll: () => [], set: (name) => writes.push(name) }),
    },
  };
  const helpers = load("server/auth/super-admin", imports);
  const globals = {
    process: { env: {
      NEXT_PUBLIC_SUPABASE_URL: "https://fixture.invalid",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon",
      SUPABASE_SERVICE_ROLE_KEY: "test-service",
    } },
    fetch: async (input, init) => {
      const url = new URL(input);
      const path = url.pathname.split("/").at(-1);
      const body = init.body ? JSON.parse(init.body) : null;
      calls.push({ path, body, query: url.searchParams, writes: writes.length });
      if (cancelAt === path) controller.abort();
      if (fail === path) return Response.json({ message: "private failure" }, { status: 400 });
      switch (path) {
        case "check_rate_limit": return Response.json(!limited);
        case "admin_access_identities": return Response.json([{
          id: "identity", user_id: user.id, workspace_roles: member ? ["member"] : [],
          access_key_salt: salt,
          access_key_digest: marketing ? helpers.digestSuperAdminAccessKey("d".repeat(64), salt) : storedDigest,
        }]);
        case "user_roles": return Response.json((roles ?? (member ? [] : [marketing ? "associate" : "admin"]))
          .map((role) => ({ role })));
        case "profiles": return Response.json([{ is_suspended: suspended }]);
        case userId: return Response.json(user);
        case "generate_link": return Response.json({ ...user, hashed_token: "local-token" });
        case "verify": return Response.json({ user, access_token: jwt, refresh_token: "test", expires_in: 3600 });
        case "bind_manual_administrator":
        case "bind_workspace_member":
        case "admin_access_sessions":
        case "logout": return new Response(null, { status: 204 });
        default: throw new Error("Unexpected request " + path);
      }
    },
  };
  imports["./request-deadline"] = load("lib/supabase/request-deadline", imports, globals);
  for (const file of ["lib/supabase/admin", "lib/supabase/server", "server/auth/admin-access", "server/security/rate-limit"])
    imports["@/" + file] = load(file, imports, globals);
  imports["@/server/auth/super-admin"] = helpers;
  const { loginTeamAdmin } = load("app/admin-connexion/login", imports, globals);
  return { login: () => loginTeamAdmin(form, controller.signal), calls, writes, form };
}

test("manual admin gets cookies only after binding the exact session and credential version", async () => {
  const { calls, login, writes, form } = fixture();
  assert.equal(await login(), "ok");
  assert.deepEqual(calls.slice(0, 2).map((c) => c.body.p_max_attempts).sort((a, b) => a - b), [5, 10]);
  assert.equal(calls[2].query.get("username_normalized"), "eq." + manual.manualIdentity(form).login);
  assert.equal(calls.filter((c) => c.path === "verify").length, 1);
  assert.equal(calls.at(-1).path, "bind_manual_administrator");
  assert.deepEqual(calls.at(-1).body, { p_target: userId, p_session: sessionId, p_salt: "test-salt" });
  assert.equal(calls.at(-1).writes, 0);
  assert.ok(writes.some((name) => name.startsWith("sb-")));
});

test("member and marketing logins keep their own session bindings", async () => {
  for (const [opts, expected] of [[{ member: true }, "bind_workspace_member"], [{ marketing: true }, "admin_access_sessions"]]) {
    const { calls, login } = fixture(opts);
    assert.equal(await login(), "ok");
    assert.equal(calls.at(-1).path, expected);
  }
});

test("invalid credentials, role failures, suspensions and quotas never issue a token", async () => {
  for (const [opts, result] of [
    [{ limited: true }, "limit"], [{ fail: "user_roles" }, "unavailable"], [{ suspended: true }, "invalid"],
    [{ roles: ["admin", "super_admin"] }, "invalid"], [{ roles: [] }, "invalid"], [{ wrong: true }, "invalid"],
  ]) {
    const { form, login, calls, writes } = fixture(opts);
    if (opts.wrong) form.set("accessKey", "x".repeat(26));
    assert.equal(await login(), result);
    assert.ok(!calls.some((c) => c.path === "generate_link"));
    assert.deepEqual(writes, []);
  }
});

test("binding failure only revokes the newly issued session and leaves browser cookies untouched", async () => {
  const { login, calls, writes } = fixture({ fail: "bind_manual_administrator" });
  assert.equal(await login(), "unavailable");
  assert.equal(calls.at(-1).path, "logout");
  assert.equal(calls.at(-1).query.get("scope"), "local");
  assert.deepEqual(writes, []);
});

test("a cancelled binding never publishes session cookies or retries the token exchange", async () => {
  const { login, calls, writes } = fixture({ cancelAt: "bind_manual_administrator" });
  await assert.rejects(login, { name: "AbortError" });
  assert.equal(calls.filter((c) => c.path === "verify").length, 1);
  assert.deepEqual(writes, []);
});

test("manual creation and rotation accept short and long keys that work at login", async () => {
  let stored;
  const db = {
    auth: { admin: { createUser: async () => ({ data: { user: { id: userId } } }) } },
    rpc: async (_, record) => { stored = record; return { error: null }; },
  };
  const { manageManualAdmin } = load("server/admin/manual-actions", {
    "node:crypto": crypto,
    "next/cache": { revalidatePath: () => {} },
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => db },
    "@/server/auth/roles": { requireSuperAdmin: async () => ({ id: "owner" }) },
    "@/server/auth/manual-admin.mjs": manual,
    "@/server/security/rate-limit": { checkRateLimit: async () => true },
    "@/content/admin/workspace": { profileKeys: () => ["users.view"] },
  });
  for (const [operation, value] of [["create", "a"], ["rotate", "  É+".repeat(130)]]) {
    const fields = new FormData();
    fields.set("operation", operation);
    fields.set("accessKey", value);
    if (operation === "create") {
      fields.set("firstName", "Aïcha");
      fields.set("lastName", "Exemple");
      fields.set("workspaceRoles", "operations");
    } else {
      fields.set("target", userId);
    }
    await manageManualAdmin("", fields);
    assert.equal(stored.p_operation, operation);
    assert.match(stored.p_digest, /^[0-9a-f]{64}$/);
    const { login, form } = fixture({ salt: stored.p_salt, storedDigest: stored.p_digest });
    form.set("accessKey", value);
    assert.equal(await login(), "ok");
  }
});
