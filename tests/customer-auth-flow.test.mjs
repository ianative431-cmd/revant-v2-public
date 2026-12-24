import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/app/(auth)/actions.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function fixture(session = null) {
  const calls = [];
  const redirect = (path) => { throw new Error("redirect:" + path); };
  const auth = {
    signUp: async (args) => { calls.push(["signup", args]); return { data: { session }, error: null }; },
    signInWithOtp: async (args) => { calls.push(["otp", args]); return { error: null }; },
  };
  const mocks = {
    "next/navigation": { redirect },
    "@/lib/supabase/server": { createSupabaseServerClient: async () => ({ auth }) },
    "@/lib/supabase/admin": {},
    "@/server/legal/consent": { getRequiredConsentVersions: () => ({}) },
    "@/server/security/rate-limit": {
      checkRateLimit: async () => true,
      getClientIdentifier: async () => "unknown",
      RATE_LIMIT_ERROR_MESSAGE: "Rate limited",
    },
  };
  const exports = {};
  runInNewContext(js, { exports, require: (name) => {
    if (!(name in mocks)) throw new Error("Unexpected import: " + name);
    return mocks[name];
  }, process: { env: { NEXT_PUBLIC_SITE_URL: "https://revant.example" } } });
  return { actions: exports, calls };
}

function form(fields) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}
const previous = { error: null };
const signup = () => form({ email: "test@example.com", password: "test-password", confirmation: "test-password", acceptCgu: "on", acceptConfidentialite: "on" });

test("signup without session requests confirmation rather than redirecting to account", async () => {
  const { actions, calls } = fixture();
  const result = await actions.signUpWithEmail(previous, signup());
  assert.equal(result.success, true);
  assert.equal(result.error, null);
  assert.equal(calls[0][1].options.emailRedirectTo, "https://revant.example/auth/callback?next=%2Fcompte");
});

test("signup with an authenticated session redirects to account", async () => {
  const { actions } = fixture({ access_token: "mock" });
  await assert.rejects(actions.signUpWithEmail(previous, signup()), /redirect:\/compte/);
});

test("phone login cannot create users", async () => {
  const { actions, calls } = fixture();
  const result = await actions.sendPhoneOtp(previous, form({ phone: "+22790000000" }));
  assert.equal(result.error, null);
  assert.equal(calls[0][1].options.shouldCreateUser, false);
});

test("phone signup still requires legal consent", async () => {
  const { actions, calls } = fixture();
  const result = await actions.sendPhoneOtp(previous, form({ phone: "+22790000000", mode: "inscription" }));
  assert.ok(result.error);
  assert.equal(calls.length, 0);
});

test("unknown phone mode sends no SMS", async () => {
  const { actions, calls } = fixture();
  const result = await actions.sendPhoneOtp(previous, form({ phone: "+22790000000", mode: "invalid" }));
  assert.ok(result.error);
  assert.equal(calls.length, 0);
});

test("email signup rejects mismatched or missing password confirmation before calling Auth", async () => {
  for (const confirmation of ["different-password", ""]) {
    const { actions, calls } = fixture();
    const data = signup();
    data.set("confirmation", confirmation);
    const result = await actions.signUpWithEmail(previous, data);
    assert.ok(result.error);
    assert.equal(calls.length, 0);
  }
});
