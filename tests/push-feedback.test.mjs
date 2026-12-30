import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import { describePushTest } from "../src/lib/push-readiness.mjs";
import { pushTestResult, alertPolicy, lockScreenText } from "../supabase/functions/_shared/alert-policy.mjs";

test("les résultats des prestataires ne prouvent pas l’affichage sur un appareil", () => {
  const raw = { sent: 1, expired: 1, providerDetails: "private" };
  const result = pushTestResult(raw, { android: { accepted: 1 }, apple: { accepted: 1, failed: 1 } });
  assert.deepEqual(result, { accepted: ["web", "android", "apple"], expired: true, failed: true });
  assert.match(describePushTest(result), /Vérifie la réception/);
  assert.doesNotMatch(describePushTest(result), /affiché/);
  assert.equal(describePushTest(undefined), null);
  assert.match(describePushTest(pushTestResult({ expired: 1 }, {})), /expiré/);
  assert.match(describePushTest(pushTestResult({}, { error: "native_relay" })), /Aucun service/);
  assert.match(describePushTest({ skipped: true }), /préférences/);
});

test("le relais distingue alertes, tests personnels et préférences désactivées", async () => {
  const id = "0168b172-52f5-491e-8204-000000000001";
  const fixture = "local-only";
  const data = {
    notification_vapid_keys: { public_key: fixture, private_key: fixture, subject: fixture },
    notifications: { user_id: "demo", type: "message", id, title: "test", body: "privé", data: {} },
    user_notification_preferences: { messages: true, web_push_enabled: true },
    web_push_subscriptions: [{ id: "web", endpoint: "https://example.invalid" }],
  };
  const sent = [],
    receipts = [];
  let handler, gate = "open";
  const runtime = {
    env: { get: () => "https://example.invalid" },
    serve: (f) => {
      handler = f;
    },
  };
  function createClient() {
    return {
      rpc: name => name === "revant_access_state"
        ? { abortSignal: () => ({ data: gate }) }
        : { data: { revant_notification_push_secret: fixture } },
      from(name) {
        assert.ok(Object.hasOwn(data, name), "Source de notifications inattendue");
        const query = {
          data: data[name],
          select: () => query,
          eq: () => query,
          maybeSingle: () => query,
          update(value) {
            assert.equal(name, "notifications");
            receipts.push(value.data);
            return query;
          },
        };
        return query;
      },
    };
  }
  const webpush = {
    setVapidDetails() {},
    sendNotification: async (_, message) => sent.push(JSON.parse(message)),
  };
  const relayCalls = [];
  const relay = async (url, options) => {
    relayCalls.push({ url, data: JSON.parse(options.body) });
    return Response.json({ android: { configured: true, accepted: 1 } });
  };
  const code = fs.readFileSync(
    new URL("../supabase/functions/dispatch-user-notification/index.ts", import.meta.url),
    "utf8",
  );
  const src = ts.transpile(code.slice(code.indexOf("const SUPABASE_URL =")), {
    target: ts.ScriptTarget.ES2022,
  });
  new Function(
    "Deno",
    "createClient",
    "fetch",
    "webpush",
    "alertPolicy",
    "lockScreenText",
    "pushTestResult",
    src,
  )(runtime, createClient, relay, webpush, alertPolicy, lockScreenText, pushTestResult);
  const run = async (expected = 200) => {
    const response = await handler(
      new Request("https://example.invalid", {
        method: "POST",
        headers: { authorization: "Bearer " + fixture },
        body: JSON.stringify({ notification_id: id }),
      }),
    );
    assert.equal(response.status, expected);
  };
  gate = "stopped";
  await run(503);
  assert.equal(sent.length + relayCalls.length, 0);
  gate = "open";
  await run();
  assert.equal(sent.length, 1);
  assert.doesNotMatch(sent[0].body, /privé/);
  assert.equal(receipts.length, 0);
  Object.assign(data.notifications, { type: "system", data: { kind: "push_test", category: "system" } });
  await run();
  assert.equal(sent[1].data.test, true);
  assert.equal(sent[1].data.notificationId, id);
  assert.deepEqual(receipts[0].push_result.accepted, ["web", "android"]);
  data.user_notification_preferences.system = false;
  await run();
  assert.equal(receipts[1].push_result.skipped, true);
  assert.deepEqual(
    relayCalls,
    Array(2).fill({
      url: "https://example.invalid",
      data: { notification_id: id, apns_only: true, native_only: true },
    }),
  );
  assert.equal(sent.length, 2);
});
