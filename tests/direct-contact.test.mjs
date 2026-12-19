import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { runInNewContext } from "node:vm";

function load(name, imports) {
  const exports = {};
  const source = readFileSync(new URL("../src/server/support/" + name + ".ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  runInNewContext(code, { exports, require: (k) => imports[k] });
  return exports;
}
test("contact routes only to active staff, binds replies to recipients and deduplicates concurrent responses", async () => {
  const rows = {
    user_roles: [
      { role: "admin", user_id: "a" },
      { role: "super_admin", user_id: "b" },
      { role: "admin", user_id: "off" },
      { role: "admin", user_id: "paused" },
      { role: "associate", user_id: "member" },
    ],
    profiles: ["a", "b", "off", "paused", "member"].map((id) => ({ id, is_suspended: id === "paused" })),
    admin_access_identities: ["a", "paused", "member"].map((user_id) => ({ user_id, active: true })),
    notifications: [],
  };
  const db = {
    from(table) {
      let data = rows[table];
      return {
        select() {
          return this;
        },
        eq(k, v) {
          data = data.filter((r) => r[k] === v);
          return this;
        },
        in(k, v) {
          data = data.filter((r) => v.includes(r[k]));
          return this;
        },
        get data() {
          return data;
        },
        maybeSingle() {
          return { data: data[0] };
        },
        insert(item) {
          const list = Array.isArray(item) ? item : [item];
          if (list.some((m) => data.some((r) => r.id === m.id))) return { error: { code: "23505" } };
          data.push(...list);
          return {};
        },
      };
    },
  };
  function session(id, role) {
    const user = async () => ({ id });
    const imports = {
      "node:crypto": { randomUUID },
      "next/navigation": {
        notFound() {
          throw Error("denied");
        },
      },
      "next/cache": { revalidatePath() {} },
      "@/server/auth/roles": { requireAdmin: user, getCurrentUserRole: async () => role },
      "@/server/legal/consent": { requireUserWithLegalConsent: user },
      "@/lib/supabase/admin": { createSupabaseAdminClient: () => db },
      "@/server/security/rate-limit": { checkRateLimit: async () => true },
    };
    imports["./direct"] = load("direct", imports);
    return load("contact-actions", imports).sendContact;
  }
  const form = new FormData();
  form.set("body", "Bonjour Revant");
  assert.equal(await session("client", "buyer")(null, "", form), "ok");
  const [a, b] = rows.notifications;
  assert.deepEqual(
    rows.notifications.map((n) => n.user_id),
    ["a", "b"],
  );
  assert.equal(a.data.action_url, "/admin/contact/" + a.id);
  await assert.rejects(session("member", "associate")(a.id, "", form), /denied/);
  await assert.rejects(session("a", "admin")(b.id, "", form), /denied/);
  const answers = await Promise.all([
    session("a", "admin")(a.id, "", form),
    session("b", "super_admin")(b.id, "", form),
  ]);
  assert.equal(answers.filter((x) => x === "ok").length, 1);
  assert.equal(rows.notifications.length, 3);
  assert.equal(rows.notifications[2].user_id, "client");
});
