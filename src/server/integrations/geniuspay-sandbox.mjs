import { createHmac, timingSafeEqual } from "node:crypto";

// GeniusPay V3 sandbox uses the /v2 API. Only the hosted page handles payment instruments.
const base = "https://api.geniuspay.ci/v2";
const checkoutHosts = new Set([
  "checkout.geniuspay.ci",
  "pay.geniuspay.ci",
  "sandbox.geniuspay.ci",
  "pay.genius.ci",
  "geniuspay.ci",
]);
const scenarios = { success: "success", declined: "failure", delayed: "pending" };
const statuses = {
  pending_checkout: "pending",
  pending: "pending",
  initiated: "pending",
  awaiting_otp: "pending",
  processing: "pending",
  completed: "paid",
  failed: "failed",
  cancelled: "cancelled",
  expired: "cancelled",
  refunded: "refunded",
};

export function geniusSandboxConfig(env) {
  const secretKey = env.GENIUSPAY_SECRET_KEY_SANDBOX;
  if (
    !secretKey?.startsWith("sk_sandbox_") ||
    secretKey.length < 22 ||
    (env.GENIUSPAY_WEBHOOK_SECRET_SANDBOX?.length ?? 0) < 24
  )
    return null;
  return {
    provider: /** @type {const} */ ("geniuspay"),
    environment: /** @type {const} */ ("sandbox"),
    secretKey,
  };
}

async function request(path, { config, fetchImpl = fetch }, body = null) {
  if (
    config.provider !== "geniuspay" ||
    config.environment !== "sandbox" ||
    !config.secretKey.startsWith("sk_sandbox_")
  )
    throw new Error("Sandbox required");
  const response = await fetchImpl(base + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + config.secretKey, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error("GeniusPay unavailable");
  return response.json();
}

export async function confirmGeniusAccount(options) {
  const account = await request("/account", options);
  if (account?.app?.environment !== "sandbox") throw new Error("Not a sandbox account");
}

function matches(data, row) {
  return (
    data?.reference === "RVT-TEST-" + row.id &&
    data.amount === row.amount &&
    data.currency === "XOF" &&
    typeof data.transaction_id === "string" &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(data.transaction_id) &&
    (!row.provider_reference || data.transaction_id === row.provider_reference) &&
    (data.environment === undefined || data.environment === "sandbox")
  );
}

export async function createGeniusTrial(row, options) {
  if (
    row.provider !== "geniuspay" ||
    row.status !== "pending" ||
    !Object.hasOwn(scenarios, row.scenario) ||
    !Number.isSafeInteger(row.amount) ||
    row.amount < 50
  )
    throw new Error("Invalid trial");
  const result = await request("/payments/initiate", options, {
    reference: "RVT-TEST-" + row.id,
    amount: row.amount,
    currency: "XOF",
    country_code: "NE",
    idempotency_key: row.id,
    fee_bearer: "merchant",
    metadata: { sandbox_scenario: scenarios[row.scenario] },
  });
  if (!matches(result, row) || result.environment !== "sandbox")
    throw new Error("Unmatched sandbox checkout");
  const url = new URL(result.checkout_url);
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    !checkoutHosts.has(url.hostname)
  )
    throw new Error("Unknown checkout host");
  // Neither a successful POST nor a browser redirect can confirm payment.
  return {
    status: /** @type {const} */ ("pending"),
    provider_reference: result.transaction_id,
    checkout: url.href,
  };
}

export async function verifyGeniusTrial(row, options) {
  const result = await request("/payments/" + encodeURIComponent("RVT-TEST-" + row.id), options);
  if (
    row.provider !== "geniuspay" ||
    !matches(result, row) ||
    result.country_code !== "NE" ||
    !Object.hasOwn(statuses, result.status)
  )
    throw new Error("Unmatched sandbox transaction");
  const status = statuses[result.status];
  if (row.status !== "pending" && status !== row.status && !(row.status === "paid" && status === "refunded"))
    throw new Error("Out-of-order sandbox response");
  return { status, provider_reference: result.transaction_id };
}

export function validGeniusWebhook(headers, bytes, secret, now = Date.now()) {
  if (!secret || secret.length < 24 || !headers.get("x-geniuspay-delivery")) return false;
  const match = /^t=(\d{10}),v1=([\da-f]{64})$/i.exec(headers.get("x-geniuspay-signature") ?? "");
  if (
    !match ||
    headers.get("x-geniuspay-timestamp") !== match[1] ||
    Math.abs(Math.floor(now / 1000) - Number(match[1])) > 300
  )
    return false;
  const expected = createHmac("sha256", secret)
    .update(match[1] + ".")
    .update(bytes)
    .digest();
  return timingSafeEqual(expected, Buffer.from(match[2], "hex"));
}
