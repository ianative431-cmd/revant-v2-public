import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as deployment from "../src/server/deployment-surface.mjs";

async function compile(path) {
  const source = await readFile(new URL("../src/" + path + ".ts", import.meta.url), "utf8");
  return ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

const shared = await compile("server/auth/admin-login-route");
const ownerRoute = await compile("app/super-admin-connexion/session/route");
const teamRoute = await compile("app/admin-connexion/session/route");

function fixture(login, { team = false, mode = team ? "admin-private" : "super-admin-private" } = {}) {
  const exports = {};
  const route = {};
  runInNewContext(shared, {
    exports: route, require: key => key.endsWith("/signals") ? { recordSignal: async () => true } : deployment, AbortSignal, Response,
    process: { env: { NODE_ENV: "production", REVANT_DEPLOYMENT_MODE: mode } },
  });
  const mocks = {
    "../actions": { loginOwner: login },
    "../login": { loginTeamAdmin: login },
    "@/server/auth/admin-login-route": route,
  };
  runInNewContext(team ? teamRoute : ownerRoute, { exports, require: (name) => mocks[name] });
  const prefix = team ? "admin-connexion" : "super-admin-connexion";
  return (headers = {}, signal, fields = {}) => exports.POST(new Request("http://0.0.0.0:10000/" + prefix + "/session", {
    method: "POST",
    headers: {
      origin: "https://auth.example.test",
      host: "auth.example.test",
      accept: "application/json",
      "sec-fetch-site": "same-origin",
      ...headers,
    },
    signal,
    body: new URLSearchParams({ firstName: "Test", lastName: "Fictif", accessKey: "private-form-value", ...fields }),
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
  assert.equal((await fixture(login, { mode: "admin-private" })()).status, 404);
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

test("team login checks deployment and origin, then acknowledges the session separately", async () => {
  let calls = 0;
  const login = async () => { calls++; return "ok"; };
  const post = fixture(login, { team: true });
  assert.equal((await fixture(login, { team: true, mode: "super-admin-private" })()).status, 404);
  assert.equal((await post({ origin: "https://other.example.test" })).status, 403);
  assert.equal(calls, 0);
  const response = await post();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("location"), null);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await response.json(), { result: "ok" });
  assert.equal(calls, 1);
});

test("team POST fallback never includes credentials and returns to the right form", async () => {
  const post = fixture(async () => "invalid", { team: true });
  const headers = { accept: "text/html" };
  const manual = await post(headers);
  assert.equal(manual.status, 303);
  assert.equal(manual.headers.get("location"), "/revant-gestion?etat=invalid");
  const marketing = await post(headers, undefined, { username: "not-for-the-url" });
  assert.equal(marketing.headers.get("location"), "/revant-gestion?etat=invalid&acces=marketing");
});

test("team form accepts a long encoded key beyond the old 4 KiB request limit", async () => {
  const accessKey = "é+&".repeat(600);
  const post = fixture(async (form) => {
    assert.equal(form.get("accessKey"), accessKey);
    return "ok";
  }, { team: true });
  const body = new URLSearchParams({ firstName: "Test", lastName: "Fictif", accessKey });
  assert.equal((await post({ "content-length": String(body.toString().length) }, undefined, { accessKey })).status, 200);
  assert.equal((await post({ "content-length": String(10 * 1024 * 1024) })).status, 413);
});
