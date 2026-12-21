import { geniusSandboxConfig } from "../../integrations/geniuspay-sandbox.mjs";
import {
  createIpayMobilePayment,
  getIpayMobilePaymentStatus,
  getIpayMoneyConfig,
  normalizeIpayPaymentStatus,
} from "../../integrations/ipay-money.mjs";

// These are the provider's reserved Niger sandbox numbers. Never accept a phone from the form.
const numbers = Object.freeze({
  success: "40410000000",
  declined: "40410000006",
  insufficient: "40410000004",
  delayed: "40410000008",
});
export const isScenario = (scenario) => typeof scenario === "string" && Object.hasOwn(numbers, scenario);
export const isId = (id) => typeof id === "string" && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id);

export function sandboxConfig(env = process.env) {
  if (env.REVANT_PAY_SANDBOX !== "true") return null;
  const buyers = new Set(
    (env.REVANT_PAY_TEST_BUYERS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(isId),
  );
  if (!buyers.size) return null;
  if (env.REVANT_PAY_SANDBOX_PROVIDER === "geniuspay") {
    const config = geniusSandboxConfig(env);
    return config ? { config, buyers } : null;
  }
  if (
    env.REVANT_PAY_SANDBOX_PROVIDER !== "ipay" ||
    env.IPAY_MONEY_ENVIRONMENT !== "sandbox" ||
    (env.IPAY_MONEY_WEBHOOK_SECRET?.length ?? 0) < 24
  )
    return null;
  try {
    return {
      config: {
        ...getIpayMoneyConfig(env),
        environment: /** @type {const} */ ("sandbox"),
        provider: /** @type {const} */ ("ipay"),
      },
      buyers,
    };
  } catch {
    return null;
  }
}

export function canTryOrder(order) {
  return (
    order.status === "confirmed" &&
    Boolean(order.confirmed_at) &&
    !order.cancelled_at &&
    !order.delivered_at &&
    order.currency.trim() === "XOF" &&
    Number.isSafeInteger(order.total_amount) &&
    order.total_amount >= 50 &&
    Number.isSafeInteger(order.delivery_fee) &&
    order.delivery_fee > 0 &&
    Number.isSafeInteger(order.subtotal) &&
    order.subtotal > 0 &&
    order.total_amount === order.subtotal + order.delivery_fee
  );
}

function assertSandbox(row, options) {
  if (
    options?.config?.environment !== "sandbox" ||
    options.config.provider !== "ipay" ||
    row?.provider !== "ipay" ||
    !isId(row?.id) ||
    !isScenario(row?.scenario)
  ) {
    throw new Error("Invalid sandbox trial");
  }
}

const prefix = "RVT-TEST-";
export function webhookTrial(payload) {
  const reference = payload?.data?.external_reference;
  if (typeof reference !== "string" || !reference.startsWith(prefix)) return null;
  const id = reference.slice(prefix.length);
  return isId(id) ? id : null;
}

// Both callbacks and interactive refreshes re-read the payment with merchant credentials.
// The v1 GET does not always include currency. The direct mobile API is XOF-only in Niger.
export async function verifyTrial(row, options, expectedReference = row.provider_reference) {
  assertSandbox(row, options);
  const id = prefix + row.id;
  const data = await getIpayMobilePaymentStatus(id, options);
  if (
    data.external_reference !== id ||
    data.amount !== row.amount ||
    typeof data.reference !== "string" ||
    !data.reference.trim() ||
    data.reference.length > 160 ||
    (row.provider_reference && data.reference !== row.provider_reference) ||
    (expectedReference && data.reference !== expectedReference) ||
    (data.currency !== undefined && data.currency !== "XOF") ||
    (data.country !== undefined && data.country !== "NE") ||
    data.msisdn !== numbers[row.scenario]
  ) {
    throw new Error("Unmatched sandbox trial");
  }
  const status = normalizeIpayPaymentStatus(data.status);
  if (
    row.status !== "pending" &&
    status !== row.status &&
    !(row.status === "paid" && status === "refunded")
  ) {
    throw new Error("Out-of-order sandbox response");
  }
  return { status, provider_reference: data.reference };
}

export async function startTrial(row, options) {
  assertSandbox(row, options);
  if (row.status !== "pending" || row.provider_reference) throw new Error("Trial already started");
  let created;
  try {
    created = await createIpayMobilePayment(
      {
        transactionId: prefix + row.id,
        customerName: "Revant Sandbox",
        amount: row.amount,
        msisdn: numbers[row.scenario],
      },
      options,
    );
  } catch {
    // A timeout can occur after the provider has accepted the request. Never retry POST.
  }
  const reference = created?.reference;
  if (
    reference !== undefined &&
    (typeof reference !== "string" || !reference.trim() || reference.length > 160)
  ) {
    throw new Error("Unexpected sandbox reference");
  }
  try {
    return await verifyTrial(row, options, reference);
  } catch {
    // Keep the creation reference for the next lookup, without trusting the creation status.
    return {
      status: /** @type {const} */ ("pending"),
      ...(reference ? { provider_reference: reference } : {}),
    };
  }
}
