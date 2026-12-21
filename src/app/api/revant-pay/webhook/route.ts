import { validGeniusWebhook } from "@/server/integrations/geniuspay-sandbox.mjs";
import { verifyIpayWebhookSecret } from "@/server/integrations/ipay-money.mjs";
import { sandboxConfig, webhookTrial } from "@/server/services/payments/sandbox.mjs";
import { checkNotification } from "@/server/services/payments/trials";

export async function POST(request: Request) {
  const sandbox = sandboxConfig();
  if (!sandbox) return new Response(null, { status: 404 });
  const raw = Buffer.from(await request.arrayBuffer());
  const valid =
    sandbox.config.provider === "geniuspay"
      ? validGeniusWebhook(request.headers, raw, process.env.GENIUSPAY_WEBHOOK_SECRET_SANDBOX)
      : verifyIpayWebhookSecret(request.headers.get("secret-hash"), process.env.IPAY_MONEY_WEBHOOK_SECRET);
  if (!valid) return new Response(null, { status: 401 });
  let payload: unknown;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    return new Response(null, { status: 400 });
  }
  const id = webhookTrial(payload);
  if (!id) return new Response(null, { status: 400 });
  try {
    // Never apply status, amount or beneficiary from the callback.
    await checkNotification(id, sandbox.config);
    return new Response(null, { status: 200 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
