import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/app/(auth)/actions.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function load(insertError = null) {
  const inserted = [];
  const mocks = {
    "next/navigation": { redirect() {} },
    "@/lib/supabase/server": {},
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => ({ from: () => ({ insert: async (row) => { inserted.push(row); return { error: insertError }; } }) }) },
    "@/server/legal/consent": { getRequiredConsentVersions: () => ({}) },
    "@/server/security/rate-limit": { checkRateLimit: async () => true, getClientIdentifier: async () => "unknown", RATE_LIMIT_ERROR_MESSAGE: "limite" },
  };
  const exports = {};
  runInNewContext(js, { exports, require: (name) => mocks[name], process, Date });
  return { inserted, request: (values) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(values)) form.set(k, v);
    return exports.requestSellerSignup({ error: null }, form);
  } };
}
const valid = { phone: "+22790000000", firstName: "Test", lastName: "Vendeur", acceptCgu: "on", acceptConfidentialite: "on" };

test("une demande valide est enregistrée sans statut ni compte choisis par le client", async () => {
  const app = load();
  assert.equal((await app.request({ ...valid, status: "approved", user_id: "x" })).success, true);
  assert.equal(app.inserted[0].status, undefined);
  assert.equal(app.inserted[0].user_id, undefined);
});
test("numéro, nom ou consentement manquant : rien n'est écrit", async () => {
  const app = load();
  for (const bad of [{ phone: "90000000" }, { firstName: "" }, { acceptCgu: "" }]) assert.ok((await app.request({ ...valid, ...bad })).error);
  assert.equal(app.inserted.length, 0);
});
test("doublon : réponse neutre ; autre erreur : échec signalé", async () => {
  assert.equal((await load({ code: "23505" }).request(valid)).success, true);
  assert.ok((await load({ code: "42P01" }).request(valid)).error);
});
