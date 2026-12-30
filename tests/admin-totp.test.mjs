import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { shouldBlockDeploymentPath } from "../src/server/deployment-surface.mjs";

function load(name, imports) {
  const exports = {};
  const source = readFileSync(new URL("../src/" + name + ".ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  runInNewContext(js, { exports, require: key => imports[key], process: { env: {} } });
  return exports;
}

test("le second facteur reste réservé aux deux espaces privés", () => {
  for (const mode of ["marketplace","admin-private","super-admin-private"]) {
    assert.equal(shouldBlockDeploymentPath(mode, "/verification-admin"), mode === "marketplace");
  }
});

test("la clé propriétaire reste obligatoire et le facteur confirmé impose AAL2", async () => {
  const user = {id:"owner", app_metadata:{}, factors:[]};
  let aal = "aal1", valid = false, active = true;
  const client = {
    from: () => ({select: () => ({eq: () => ({data:[{role:"super_admin"}]})})}),
    rpc: name => ({data: name === "revant_admin_visit" && active}),
    auth: { getClaims: () => ({data:{claims:{sub:user.id,aal}}}) },
  };
  const { requireAdmin } = load("server/auth/roles", {
    react: { cache: f => f },
    "next/navigation": { redirect: path => {throw new Error(path);} },
    "./owner-session": { verifiedOwnerSession: () => valid },
    "@/lib/supabase/server": { createSupabaseServerClient: async () => client },
    "@/server/legal/consent": { requireUserWithLegalConsent: () => user },
    "@/server/auth/session": { getCurrentUser: () => user },
    "@/server/deployment-surface.mjs": { resolveDeploymentMode: () => "super-admin-private" },
  });
  await assert.rejects(requireAdmin(), /revant-maitre/);
  valid = true;
  await assert.rejects(requireAdmin(), /verification-admin/);
  user.factors.push({factor_type:"totp",status:"unverified"});
  await assert.rejects(requireAdmin(), /verification-admin/);
  user.factors[0].status = "verified";
  await assert.rejects(requireAdmin(), /verification-admin/);
  aal = "aal2";
  assert.equal(await requireAdmin(),user);
  active = false;
  await assert.rejects(requireAdmin(), /verification-admin/);
  valid = false;
  await assert.rejects(requireAdmin(), /revant-maitre/);
});

test("l’association exige une connexion récente et ne remplace aucun facteur vérifié", async () => {
  let recent = false, allowed = true;
  const factors = [{ id: "pending", status: "unverified", factor_type: "totp" }];
  const calls = [];
  const mfa = {
    listFactors: () => ({ data: { all: factors } }),
    enroll: () => ({ data: { id: "pending", totp: {qr_code:"fixture"} } }),
    challengeAndVerify: args => { calls.push(args.factorId); return {data:{user:{id:"admin"}}}; },
  };
  const { prepareFactor, verifyFactor } = load("app/verification-admin/actions", {
    "next/navigation": { redirect: path => { throw new Error(path); } },
    "@/lib/supabase/server": { createSupabaseServerClient: () => ({auth: { mfa }}) },
    "@/server/auth/roles": { requireAdminForMfa: () => ({ id: "admin" }) },
    "@/server/security/rate-limit": { checkRateLimit: () => allowed },
    "@/server/auth/super-admin-proof": { hasRecentSuperAdminAuthMethod: () => recent },
  });
  assert.ok((await prepareFactor()).error);
  const form = new FormData();
  form.set("code","123456");
  form.set("factorId","pending");
  assert.ok((await verifyFactor({},form)).error);
  recent = true;
  assert.equal((await prepareFactor()).qr,"fixture");
  factors.push({ id: "known", status: "verified", factor_type: "totp" });
  assert.ok((await prepareFactor()).error);
  for (const id of ["other","pending"]) {
    form.set("factorId",id);
    assert.ok((await verifyFactor({},form)).error);
  }
  form.set("factorId","known");
  allowed = false;
  assert.ok((await verifyFactor({},form)).error);
  allowed = true;
  await assert.rejects(verifyFactor({},form), /\/admin/);
  assert.deepEqual(calls, ["known"]);
});
