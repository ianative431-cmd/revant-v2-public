import { verifyIpayWebhookSecret } from "@/server/integrations/ipay-money.mjs";
import { sandboxConfig } from "@/server/services/payments/sandbox.mjs";
import { checkPending } from "@/server/services/payments/trials";

export async function POST(request: Request) {
  const sandbox = sandboxConfig();
  const token = process.env.REVANT_PAY_RECONCILE_SECRET;
  if (!sandbox || !token || token.length < 24) return new Response(null, { status: 404 });
  if (!verifyIpayWebhookSecret(request.headers.get("authorization"), "Bearer " + token))
    return new Response(null, { status: 401 });
  try {
    const result = await checkPending(sandbox.config);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
