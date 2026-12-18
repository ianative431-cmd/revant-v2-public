import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/app/super-admin-connexion/session/route.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function fixture(loginOwner, allowed = true) {
  const exports = {};
  const mocks = { "../actions": { loginOwner }, "@/server/auth/owner": { ownerSurface: () => allowed } };
  runInNewContext(js, { exports, require: (name) => mocks[name], AbortSignal, Response });
  return (headers = {}, signal) => exports.POST(new Request("http://0.0.0.0:10000/super-admin-connexion/session", {
    method: "POST",
    headers: {
      origin: "https://auth.example.test",
      host: "auth.example.test",
      accept: "application/json",
      "sec-fetch-site": "same-origin",
      ...headers,
    },
    signal,
    body: new URLSearchParams({ firstName: "Test", lastName: "Fictif", accessKey: "private-form-value" }),
  }));
}

test("owner login acknowledges the session without following a dashboard redirect", async () => {
  let calls = 0;
  const post = fixture(async (fields, signal) => {
    calls++;
    assert.equal(fields.get("accessKey"), "private-form-value");
    assert.equal(signal.aborted, false);
    return "ok";
  });
  const response = await post();
  assert.equal(calls, 1);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("location"), null);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await response.json(), { result: "ok" });
});

test("owner form before hydration redirects with GET, without credentials in the URL", async () => {
  for (const [result, location] of [["ok", "/admin"], ["invalid", "/revant-maitre?etat=invalid"]]) {
    const response = await fixture(async () => result)({ accept: "text/html" });
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), location);
  }
});

test("owner login rejects foreign requests and other deployments before authentication", async () => {
  let calls = 0;
  const login = async () => { calls++; return "ok"; };
  const post = fixture(login);
  assert.equal((await fixture(login, false)()).status, 404);
  assert.equal((await post({ origin: "https://another.example.test" })).status, 403);
  assert.equal((await post({ "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await post({ "content-type": "application/json" })).status, 415);
  assert.equal((await post({ "content-length": "5000" })).status, 413);
  assert.equal(calls, 0);
});

test("owner login exposes only a retry status for failures and cancellation", async () => {
  const controller = new AbortController();
  for (const [result, status] of [["invalid", 401], ["limit", 429], ["unavailable", 503], ["timeout", 504]]) {
    const post = fixture(async (_fields, signal) => {
      if (result === "timeout") {
        controller.abort();
        signal.throwIfAborted();
        return "ok";
      }
      if (result === "unavailable") throw new Error("private details");
      return result;
    });
    const response = await post({}, controller.signal);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { result });
  }
});
