import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { COOKIE_CONSENT_NAME, parseConsentCookie } from "@/lib/cookie-consent";
import { normalizeCommerceEvent } from "@/lib/nexus-commerce.mjs";
import { checkRateLimit, getClientIdentifier } from "@/server/security/rate-limit";
import { resolveDeploymentMode } from "@/server/deployment-surface.mjs";

export async function POST(request: Request) {
  const empty = (status = 204) => new NextResponse(null, {status, headers:{"Cache-Control":"no-store"}});
  if (process.env.REVANT_NEXUS_ANALYTICS !== "enabled" ||
      resolveDeploymentMode(process.env.REVANT_DEPLOYMENT_MODE,process.env.NODE_ENV) !== "marketplace") return empty(404);
  try {
    const origin = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "").origin;
    if (request.headers.get("origin") !== origin || !request.headers.get("content-type")?.startsWith("application/json")) return empty(403);
    const consent = parseConsentCookie((await cookies()).get(COOKIE_CONSENT_NAME)?.value);
    if (!consent || consent.categories.analytics !== true) return empty();
    const reader = request.body?.getReader();
    if (!reader) return empty(400);
    let length = 0;
    const decoder = new TextDecoder();
    let raw = "";
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > 512) { await reader.cancel(); return empty(413); }
      raw += decoder.decode(part.value,{stream:true});
    }
    raw += decoder.decode();
    const event = normalizeCommerceEvent(JSON.parse(raw),consent);
    if (!event || !["product_click","product_view"].includes(event.type)) return empty(400);
    const client = await getClientIdentifier();
    if (client === "unknown" || !(await checkRateLimit("nexus-event:"+client,60,60))) return empty(429);
    const db = createSupabaseAdminClient() as unknown as SupabaseClient;
    const {error} = await db.rpc("nexus_record_product_event",{p_product_id:event.productId,p_event_type:event.type});
    return empty(error ? 503 : 204);
  } catch { return empty(400); }
}
