import assert from "node:assert/strict";
import test from "node:test";
import { estimateSale } from "../src/lib/revant-pay-estimate.mjs";
import {
  canTryOrder,
  sandboxConfig,
  startTrial,
  verifyTrial,
  webhookTrial,
} from "../src/server/services/payments/sandbox.mjs";

const id = "0168b172-52f5-491e-8204-000000000001";
const trial = {
  id,
  provider: "ipay",
  scenario: "success",
  status: "pending",
  amount: 13500,
  provider_reference: null,
};
const detail = {
  reference: "test-ref",
  external_reference: "RVT-TEST-" + id,
  status: "succeeded",
  amount: trial.amount,
  msisdn: "40410000000",
};
const env = {
  IPAY_MONEY_ENABLED: "true",
  IPAY_MONEY_ENVIRONMENT: "sandbox",
  IPAY_MONEY_SECRET_KEY_SANDBOX: "local-only-fake-secret",
  IPAY_MONEY_WEBHOOK_SECRET: "local-only-fake-webhook-value",
  REVANT_PAY_SANDBOX: "true",
  REVANT_PAY_SANDBOX_PROVIDER: "ipay",
  REVANT_PAY_TEST_BUYERS: id,
};
const { config } = sandboxConfig(env);
const lookup = (fields) => ({ config, fetchImpl: async () => Response.json({ ...detail, ...fields }) });

test("no live credentials, unconfigured sandbox or unlisted account can start a trial", async () => {
  assert.equal(sandboxConfig({}), null);
  for (const key of Object.keys(env)) assert.equal(sandboxConfig({ ...env, [key]: "" }), null);
  assert.equal(
    sandboxConfig({
      ...env,
      IPAY_MONEY_ENVIRONMENT: "live",
      IPAY_MONEY_SECRET_KEY_LIVE: "local-only-fake-secret",
    }),
    null,
  );
  assert.equal(sandboxConfig(env).buyers.has("other"), false);
  for (const scenario of ["invalid", "__proto__", "40410000001"]) {
    await assert.rejects(startTrial({ ...trial, scenario }, lookup({})));
  }
  await assert.rejects(startTrial(trial, { config: { ...config, environment: "live" } }));
});

test("a confirmed, consistent order with shipping is required", () => {
  const order = {
    status: "confirmed",
    confirmed_at: "2026-12-01",
    currency: "XOF",
    delivery_fee: 500,
    subtotal: 12500,
    total_amount: 13000,
  };
  assert.equal(canTryOrder(order), true);
  for (const patch of [
    { status: "pending" },
    { confirmed_at: null },
    { currency: "EUR" },
    { subtotal: 20, total_amount: 45, delivery_fee: 25 },
    { cancelled_at: "2026-12-02" },
    { delivery_fee: 0, total_amount: 12500 },
    { total_amount: 13001 },
    { subtotal: 12499.5, delivery_fee: 500.5 },
  ])
    assert.equal(canTryOrder({ ...order, ...patch }), false);
});

test("creation does not settle a trial and only test data is sent", async () => {
  const calls = [];
  const result = await startTrial(trial, {
    config,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return Response.json(options.method === "POST" ? detail : { ...detail, status: "pending" });
    },
  });
  assert.deepEqual(result, { provider_reference: "test-ref", status: "pending" });
  assert.deepEqual(
    calls.map((x) => x.options.method),
    ["POST", "GET"],
  );
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    amount: 13500,
    currency: "XOF",
    country: "NE",
    transaction_id: detail.external_reference,
    customer_name: "Revant Sandbox",
    msisdn: detail.msisdn,
  });
  assert.ok(calls[1].url.endsWith("/payments/" + detail.external_reference));
});

test("a creation timeout is followed by one status lookup, never a second charge", async () => {
  for (const found of [true, false]) {
    const calls = [];
    const result = await startTrial(trial, {
      config,
      fetchImpl: async (url, opts) => {
        calls.push(opts.method);
        if (opts.method === "POST") throw new Error("timeout");
        return found ? Response.json(detail) : Response.json({}, { status: 404 });
      },
    });
    assert.deepEqual(calls, ["POST", "GET"]);
    assert.equal(result.status, found ? "paid" : "pending");
  }
});

test("a callback is only a hint and the authenticated status must match", async () => {
  assert.equal(webhookTrial({ data: { ...detail, status: "failed" } }), id);
  assert.equal(webhookTrial({ data: { external_reference: id } }), null);
  assert.equal(webhookTrial(null), null);
  for (const patch of [
    { amount: 13501 },
    { amount: "13500" },
    { currency: "EUR" },
    { country: "CM" },
    { status: "unknown" },
    { external_reference: "other" },
    { reference: "" },
    { msisdn: "40410000006" },
  ])
    await assert.rejects(verifyTrial(trial, lookup(patch)));
  await assert.rejects(verifyTrial(trial, lookup({}), "a-different-reference"));
  assert.equal((await verifyTrial(trial, lookup({ status: "failed" }))).status, "failed");
  const paid = { ...trial, status: "paid", provider_reference: detail.reference };
  assert.equal((await verifyTrial(paid, lookup({}))).status, "paid");
  assert.equal((await verifyTrial(paid, lookup({ status: "refunded" }))).status, "refunded");
  for (const status of ["failed", "pending", "cancelled"])
    await assert.rejects(verifyTrial(paid, lookup({ status })));
  await assert.rejects(verifyTrial({ ...paid, status: "refunded" }, lookup({})));
});

test("sale estimate rounds commission once and excludes delivery fees", () => {
  assert.deepEqual(estimateSale("12500", "1000", "3,5"), { total: 13500, seller: 12062, commission: 438 });
  assert.deepEqual(estimateSale("1000000000", "0", "0.0001"), {
    total: 1000000000,
    seller: 999999000,
    commission: 1000,
  });
  assert.equal(estimateSale("500", "100", "100").seller, 0);
  for (const bad of ["", "-2", "101", "100,0001", "3.25551", "1e1"])
    assert.equal(estimateSale("1", "0", bad), null);
  for (const bad of ["1.5", "-4", "1000000001", "1e1"]) assert.equal(estimateSale(bad, "0", "3"), null);
});

import { createHmac } from "node:crypto";
import {
  confirmGeniusAccount,
  createGeniusTrial,
  verifyGeniusTrial,
  validGeniusWebhook,
} from "../src/server/integrations/geniuspay-sandbox.mjs";

const geniusEnv = {
  REVANT_PAY_SANDBOX: "true",
  REVANT_PAY_SANDBOX_PROVIDER: "geniuspay",
  REVANT_PAY_TEST_BUYERS: id,
  GENIUSPAY_SECRET_KEY_SANDBOX: "sk_sandbox_fake-local-token",
  GENIUSPAY_WEBHOOK_SECRET_SANDBOX: "fake-signature-for-local-tests",
};
const genius = sandboxConfig(geniusEnv);
const hosted = { ...trial, provider: "geniuspay" };
const response = {
  transaction_id: "0168b172-52f5-491e-8204-000000000058",
  amount: 13500,
  currency: "XOF",
  country_code: "NE",
  status: "completed",
  environment: "sandbox",
  reference: "RVT-TEST-" + id,
  checkout_url: "https://checkout.geniuspay.ci/local",
};
function fakeGenius(fields) {
  return { config: genius.config, fetchImpl: async () => Response.json({ ...response, ...fields }) };
}

test("the provider is an explicit choice, with no fallback to another account", async () => {
  assert.equal(sandboxConfig({ ...env, REVANT_PAY_SANDBOX_PROVIDER: "other" }), null);
  assert.equal(
    sandboxConfig({ ...env, ...geniusEnv, GENIUSPAY_SECRET_KEY_SANDBOX: "sk_live_fake-local-token" }),
    null,
  );
  await assert.rejects(confirmGeniusAccount(fakeGenius({ app: { environment: "live" } })));
  await confirmGeniusAccount(fakeGenius({ app: { environment: "sandbox" } }));
  await assert.rejects(createGeniusTrial(trial, fakeGenius({})));
  await assert.rejects(startTrial(hosted, lookup({})));
  await assert.rejects(verifyGeniusTrial(trial, fakeGenius({})));
});

test("GeniusPay initiation creates an isolated hosted session in NE/XOF with an idempotency key", async () => {
  const created = await createGeniusTrial(hosted, {
    config: genius.config,
    fetchImpl: async (url, opts) => {
      assert.equal(url, "https://api.geniuspay.ci/v2/payments/initiate");
      assert.equal(opts.method, "POST");
      assert.deepEqual(JSON.parse(opts.body), {
        reference: response.reference,
        amount: 13500,
        currency: "XOF",
        country_code: "NE",
        idempotency_key: id,
        fee_bearer: "merchant",
        metadata: { sandbox_scenario: "success" },
      });
      return Response.json(response);
    },
  });
  assert.equal(created.status, "pending");
  assert.equal(created.checkout, response.checkout_url);
  for (const patch of [
    { environment: "live" },
    { checkout_url: "https://other.example" },
    { amount: 12 },
    { reference: "other" },
  ])
    await assert.rejects(createGeniusTrial(hosted, fakeGenius(patch)));
});

test("only the authenticated GeniusPay lookup can settle the matching sandbox amount", async () => {
  const row = { ...hosted, provider_reference: response.transaction_id };
  for (const [status, expected] of [
    ["completed", "paid"],
    ["processing", "pending"],
    ["failed", "failed"],
    ["expired", "cancelled"],
    ["refunded", "refunded"],
  ])
    assert.equal((await verifyGeniusTrial(row, fakeGenius({ status }))).status, expected);
  for (const patch of [
    { amount: 500 },
    { currency: "EUR" },
    { country_code: "CI" },
    { transaction_id: id },
    { reference: "other" },
    { status: "unknown" },
  ])
    await assert.rejects(verifyGeniusTrial(row, fakeGenius(patch)));
});

test("GeniusPay callback validation uses the original request bytes and delivery timestamp", () => {
  const stamp = "1781000000",
    now = Number(stamp) * 1000;
  const bytes = Buffer.from(JSON.stringify({ data: { external_reference: response.reference } }));
  const secret = geniusEnv.GENIUSPAY_WEBHOOK_SECRET_SANDBOX;
  const mac = createHmac("sha256", secret)
    .update(stamp + ".")
    .update(bytes)
    .digest("hex");
  const headers = new Headers({
    "x-geniuspay-delivery": "local",
    "x-geniuspay-signature": "t=" + stamp + ",v1=" + mac,
    "x-geniuspay-timestamp": stamp,
  });
  assert.equal(validGeniusWebhook(headers, bytes, secret, now), true);
  assert.equal(validGeniusWebhook(headers, bytes, secret, now + 301000), false);
  assert.equal(validGeniusWebhook(headers, Buffer.from("{}"), secret, now), false);
  headers.delete("x-geniuspay-delivery");
  assert.equal(validGeniusWebhook(headers, bytes, secret, now), false);
});
