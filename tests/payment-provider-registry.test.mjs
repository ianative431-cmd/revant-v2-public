import test from "node:test";
import assert from "node:assert/strict";
import {
  createPaymentProviderRegistry,
  PaymentProviderRegistryError,
} from "../src/server/integrations/payment-provider-registry.mjs";

function adapter(code = "ipay") {
  return {
    code,
    createPayment: async () => ({ status: "pending" }),
    getPaymentStatus: async () => ({ status: "pending" }),
    verifyWebhook: () => false,
    normalizeStatus: () => "pending",
  };
}

test("registry resolves a registered provider by normalized code", () => {
  const ipay = adapter("iPay");
  const registry = createPaymentProviderRegistry([ipay]);

  assert.equal(registry.get("IPAY"), ipay);
  assert.equal(registry.has("ipay"), true);
  assert.deepEqual(registry.list(), ["ipay"]);
});

test("registry rejects duplicate provider codes", () => {
  assert.throws(
    () => createPaymentProviderRegistry([adapter("ipay"), adapter("IPAY")]),
    (error) =>
      error instanceof PaymentProviderRegistryError &&
      error.code === "duplicate_provider",
  );
});

test("registry rejects adapters missing required operations", () => {
  assert.throws(
    () => createPaymentProviderRegistry([{ code: "ipay" }]),
    (error) =>
      error instanceof PaymentProviderRegistryError &&
      error.code === "invalid_provider_adapter",
  );
});

test("registry rejects unknown providers without fallback to another gateway", () => {
  const registry = createPaymentProviderRegistry([adapter("ipay")]);

  assert.throws(
    () => registry.get("et el moni"),
    (error) =>
      error instanceof PaymentProviderRegistryError &&
      error.code === "provider_not_supported",
  );
});
