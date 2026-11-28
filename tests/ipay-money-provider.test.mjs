import test from "node:test";
import assert from "node:assert/strict";
import {
  createIpayMoneyProviderAdapter,
} from "../src/server/integrations/ipay-money-provider.mjs";

const config = {
  environment: "sandbox",
  secretKey: "sk_sandbox_test_key_not_real",
};

function response(body) {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  };
}

test("iMoney adapter routes mobile checkout through the existing direct-payment API", async () => {
  let request;
  const provider = createIpayMoneyProviderAdapter({
    config,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return response({ status: "initiated", reference: "ipay-mobile-ref" });
    },
  });

  const result = await provider.createPayment({
    channel: "mobile",
    amount: 1000,
    country: "NE",
    currency: "XOF",
    msisdn: "40410000000",
    transactionId: "RVT-TEST-100",
    customerName: "Revant Sandbox",
  });

  assert.equal(result.reference, "ipay-mobile-ref");
  assert.equal(request.url, "https://i-pay.money/api/v1/payments");
  assert.equal(request.options.headers["Ipay-Payment-Type"], "mobile");
});

test("iMoney adapter routes card and other checkout channels through hosted checkout", async () => {
  let request;
  const provider = createIpayMoneyProviderAdapter({
    config,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return response({
        status: "initiated",
        reference: "hosted-ref-12345678901234567890123456789012",
        page_url: "https://pay.i-pay.money/secure",
      });
    },
  });

  const result = await provider.createPayment({
    channel: "hosted",
    amount: 1500,
    title: "Commande Revant",
    description: "Paiement sandbox",
    successUrl: "https://revant.example/success",
    failureUrl: "https://revant.example/failure",
  });

  assert.equal(result.page_url, "https://pay.i-pay.money/secure");
  assert.equal(request.url, "https://i-pay.money/api/v1/external_payments");
  assert.equal(request.options.headers["Ipay-Payment-Type"], "external_payment");
});

test("iMoney adapter rejects unsupported channels instead of silently choosing a payment path", async () => {
  const provider = createIpayMoneyProviderAdapter({ config });

  assert.throws(
    () => provider.createPayment({ channel: "wallet_transfer" }),
    (error) => error.code === "unsupported_payment_channel",
  );
});

test("iMoney adapter exposes verified status, webhook-secret and status-normalization operations", () => {
  const provider = createIpayMoneyProviderAdapter({ config });

  assert.equal(
    provider.verifyWebhook({
      receivedSecret: "shared-secret",
      expectedSecret: "shared-secret",
    }),
    true,
  );
  assert.equal(provider.normalizeStatus("succeeded"), "paid");
});
