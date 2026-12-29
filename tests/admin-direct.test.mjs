import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as crypto from "node:crypto";
import * as buffer from "node:buffer";
import { createClient } from "@supabase/supabase-js";
import ts from "typescript";

// Exercise the actual server actions and PostgREST filters against in-memory responses only.
const compiled = new Map();
function load(file, imports) {
  if (!compiled.has(file)) {
    const source = readFileSync(new URL("../src/" + file + ".ts", import.meta.url), "utf8");
    compiled.set(file, ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText);
  }
  const exports = {};
  runInNewContext(compiled.get(file), { exports, require: key => imports[key], File, FormData, URL });
  return exports;
}

const actor = "0d56dcb7-aeba-4bfe-8a4e-2f8bd355531a";
const account = "1178c12c-f0b8-4179-a4ae-50dfff7858bb";
const identity = "92fae711-21f7-47b8-91ef-f448f88992f7";

function fixture(options = {}) {
  const calls = [], delivered = [], audits = [], sessions = [], limits = [], devices = [];
  const ids = Array.from({ length: options.size ?? 3 }, (_, i) => String(i + 1).padStart(4, "0"));
  let campaign = null;
  const db = createClient("https://example.invalid", "test", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, init) => {
      const url = new URL(input);
      const path = url.pathname.split("/").pop();
      const params = Object.fromEntries(url.searchParams);
      const method = init.method;
      const data = init.body ? JSON.parse(init.body) : null;
      calls.push({ path, method, params });
      const reply = (body, status = 200) => new Response(JSON.stringify(body), {
        status, headers: { "Content-Type": "application/json" },
      });
      const error = () => reply({ message: "internal-only-detail", code: "TEST" }, 400);
      if (path === "profiles") {
        if (params.id === "eq." + actor) return options.profileError ? error() : reply([{ is_suspended: !!options.suspended }]);
        // Simulate a PostgREST instance with a lower than requested row limit.
        const cursor = params.id?.slice(3) ?? "";
        return reply(ids.filter(id => id > cursor).slice(0, 80).map(id => ({ id })));
      }
      if (path === "admin_access_identities") {
        if (options.inactive) return reply([]);
        return reply([{ user_id: options.self ? actor : account, workspace_roles: options.profiles ?? ["communication"] }]);
      }
      if (path === "user_roles") return options.roleError ? error() : reply(options.ownerTarget ? [{ role: "super_admin" }] : []);
      if (path === "notification_campaigns") {
        if (method === "GET") return reply(campaign ? [campaign] : []);
        if (method === "POST") campaign = data;
        if (method === "PATCH") Object.assign(campaign, data);
        return reply(campaign);
      }
      if (path === "user_notification_preferences") {
        return options.preferencesError ? error() : reply([{ user_id: ids[1] }]);
      }
      if (path === "admin_actions") {
        if (options.auditError) return error();
        audits.push(data);
        return reply(null);
      }
      if (path === "notifications") {
        if (options.partial && delivered.length) return error();
        delivered.push(...data);
        return reply(null);
      }
      if (method === "PATCH" && path === "admin_access_sessions") {
        sessions.push({ params, data });
        return reply(null);
      }
      return error();
    } },
  });
  const role = options.role ?? "admin";
  const requireSuperAdmin = async () => {
    if (role !== "super_admin" || options.expired) throw new Error("protected");
    return { id: actor };
  };
  const imports = {
    "node:crypto": crypto, "node:buffer": buffer, react: { cache: f => f },
    "next/cache": { revalidatePath: () => {} },
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => db },
    "@/lib/supabase/server": { createSupabaseServerClient: async () => ({
      rpc: async (name, args) => { devices.push([name, args.p_device_id]); return { error: null }; },
    }) },
    "@/server/auth/super-admin": {
      hasAal2: async () => !!options.aal2, isTrustedSuperAdminDevice: async () => !!options.trusted,
      isSuperAdminUser: async () => role === "super_admin",
    },
    "@/server/security/rate-limit": { checkRateLimit: async (...args) => { limits.push(args); return !options.limited; } },
    "@/server/auth/roles": {
      requireAdmin: async () => { if (options.expired) throw new Error("expired"); return { id: actor }; },
      requireSuperAdmin,
      getCurrentUserRole: async () => role,
      getCurrentUserPermissions: async () => options.permissions ?? ["messages.view", "marketing.manage"],
      hasPermission: async key => key === "audit.view" && !options.noAudit,
    },
  };
  imports["./workspace-roles"] = load("server/admin/workspace-roles", imports);
  const access = load("server/admin/broadcast-access", imports);
  imports["@/server/admin/broadcast-access"] = access;
  const { sendDirectMessageAction, sendNotificationCampaignAction } = load("app/admin/notifications/actions", imports);
  const { endTeamSessions } = load("app/admin/securite/actions", imports);
  const { changeSuperAdminDevice } = load("app/admin-connexion/actions", imports);
  const form = new FormData();
  form.set("title", "Avis de service");
  form.set("body", "Le support ouvre à 8 h.");
  form.set("requestId", crypto.randomUUID());
  form.set("category", "message");
  form.set("confirmDispatch", "yes");
  form.set("identityId", identity);
  form.set("confirm", "yes");
  form.set("deviceId", identity);
  form.set("operation", "approve");
  return {
    form, calls, delivered, audits, sessions, limits, devices, campaign: () => campaign,
    rights: access.messageAccess, send: () => sendDirectMessageAction({}, form),
    studio: () => sendNotificationCampaignAction({}, form), close: () => endTeamSessions({}, form),
    device: () => changeSuperAdminDevice({}, form),
  };
}

test("Broadcasts require a live owner or active Communication administrator with both permissions", async () => {
  assert.equal((await fixture({ role: "super_admin", permissions: [] }).rights()).canSend, true);
  assert.equal((await fixture().rights()).canSend, true);
  for (const opts of [
    { role: "associate" }, { role: "support_admin" }, { profiles: ["finance"] }, { inactive: true },
    { permissions: ["marketing.manage"] }, { permissions: ["messages.view"] }, { profileError: true },
    { suspended: true }, { suspended: true, role: "super_admin" },
  ]) {
    const f = fixture(opts);
    assert.ok((await f.send()).error);
    assert.equal(f.campaign(), null);
  }
  const support = await fixture({ permissions: ["support.manage"] }).rights();
  assert.ok(support.canView && !support.canSend);
  await assert.rejects(fixture({ expired: true }).send(), /expired/);
  await assert.rejects(fixture().studio(), /protected/);
});

test("Direct announcements fix the audience, destination and marker, including across short database pages", async () => {
  const f = fixture({ size: 264 });
  f.form.set("audience", "team");
  f.form.set("actionUrl", "/admin");
  f.form.set("notificationType", "system");
  const result = await f.send();
  assert.equal(result.recipientCount, 264);
  assert.equal(new Set(f.delivered.map(n => n.user_id)).size, 264);
  assert.ok(f.delivered.every(n => n.type === "message" && n.data.kind === "revant_direct" &&
    n.data.action_url === "/messages/revant" && n.data.audience === "all"));
  assert.equal(f.campaign().created_by, actor);
  assert.equal(f.campaign().status, "sent");
  assert.deepEqual(f.limits, [["signal-campaign:" + actor, 3, 60]]);
  const pages = f.calls.filter(c => c.path === "profiles" && c.params.select === "id");
  assert.equal(pages.length, 5);
  assert.ok(pages.every(c => c.params.is_suspended === "eq.false"));
  assert.equal(f.audits.length, 1);
  assert.equal(f.audits[0].metadata.channel, "messages");
  assert.equal(f.audits[0].metadata.body, undefined);
  assert.equal((await f.send()).success, true);
  f.form.set("body", "Un autre texte");
  assert.equal((await f.send()).success, false);
  assert.equal(f.delivered.length, 264);
});

test("Only affirmative promotion preferences authorize commercial delivery", async () => {
  const f = fixture({ role: "super_admin" });
  f.form.set("category", "promotion");
  assert.equal((await f.send()).recipientCount, 1);
  assert.equal(f.delivered[0].user_id, "0002");
  assert.equal(f.delivered[0].type, "promotion");
  assert.equal(f.calls.find(c => c.path === "user_notification_preferences").params.promotions, "eq.true");
  const failed = fixture({ preferencesError: true });
  failed.form.set("category", "promotion");
  assert.ok((await failed.send()).error);
  assert.equal(failed.delivered.length, 0);
});

test("Confirmation, type, request id, quota and audit are mandatory before delivery", async () => {
  for (const key of ["confirmDispatch", "category", "requestId", "body"]) {
    const f = fixture();
    f.form.set(key, "");
    assert.ok((await f.send()).error);
    assert.equal(f.delivered.length, 0);
  }
  for (const opts of [{ limited: true }, { auditError: true }, { size: 0 }]) {
    const f = fixture(opts);
    assert.ok((await f.send()).error);
    assert.equal(f.delivered.length, 0);
    if (opts.auditError) assert.equal(f.campaign().status, "failed");
  }
});

test("An interrupted broadcast reports confirmed recipients and replay does not resend", async () => {
  const f = fixture({ size: 251, partial: true });
  const result = await f.send();
  assert.equal(result.success, false);
  assert.equal(result.recipientCount, 250);
  assert.equal(f.campaign().status, "partial");
  await f.send();
  assert.equal(f.delivered.length, 250);
});

test("Only the owner can close audited, unexpired sessions of the selected team identity", async () => {
  await assert.rejects(fixture().close(), /protected/);
  for (const opts of [{ noAudit: true }, { self: true }, { ownerTarget: true }, { roleError: true },
    { inactive: true }, { auditError: true }, { limited: true }]) {
    const f = fixture({ role: "super_admin", ...opts });
    assert.ok((await f.close()).error);
    assert.equal(f.sessions.length, 0);
  }
  const f = fixture({ role: "super_admin" });
  f.form.delete("confirm");
  assert.ok((await f.close()).error);
  f.form.set("confirm", "yes");
  assert.ok((await f.close()).message);
  assert.equal(f.audits[0].target_id, account);
  assert.equal(f.sessions.length, 1);
  const { params, data } = f.sessions[0];
  assert.equal(params.user_id, "eq." + account);
  assert.equal(params.identity_id, "eq." + identity);
  assert.equal(params.revoked_at, "is.null");
  assert.equal(params.expires_at, "gt." + data.revoked_at);
  assert.deepEqual(Object.keys(data), ["revoked_at"]);
});

test("Device changes require owner proof, confirmation, second factor and a trusted device", async () => {
  await assert.rejects(fixture().device(), /protected/);
  await assert.rejects(fixture({ role: "super_admin", expired: true }).device(), /protected/);
  for (const options of [{ trusted: true }, { aal2: true }, { trusted: true, aal2: true, limited: true }]) {
    const f = fixture({ role: "super_admin", ...options });
    assert.ok((await f.device()).error);
    assert.equal(f.devices.length, 0);
  }
  const f = fixture({ role: "super_admin", trusted: true, aal2: true });
  f.form.delete("confirm");
  assert.ok((await f.device()).error);
  f.form.set("confirm", "yes");
  assert.ok((await f.device()).message);
  f.form.set("operation", "revoke");
  assert.ok((await f.device()).message);
  assert.deepEqual(f.devices, [["admin_approve_super_admin_device", identity], ["admin_revoke_super_admin_device", identity]]);
});
