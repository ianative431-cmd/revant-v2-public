import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin, hasPermission } from "@/server/auth/roles";
import { accessState } from "@/server/security/gate";
import { recentMfa } from "@/server/security/recent-mfa";
import { checkRateLimit } from "@/server/security/rate-limit";

function answer(status: number, result: string) {
  return Response.json({ result }, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  const local = host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  if (!host || (site && site !== "same-origin") ||
      (origin !== "https://" + host && !(local && origin === "http://" + host)) ||
      request.headers.get("x-revant-action") !== "stop") return answer(403, "denied");

  const actor = await requireSuperAdmin();
  if (!await hasPermission("audit.view")) return answer(403, "denied");
  const session = await recentMfa(actor.id);
  if (!session) return answer(403, "verify");
  if (!await checkRateLimit("emergency:" + actor.id, 5, 300)) return answer(429, "limit");

  // A timeout can occur after commit. Check the durable state independently.
  try {
    const admin = createSupabaseAdminClient(AbortSignal.timeout(8000));
    await admin.rpc("revant_emergency_stop", { p_actor: actor.id, p_session: session });
  } catch {
    // No automatic retry and no disclosure of internal errors.
  }
  return await accessState() === "stopped" ? answer(200, "stopped") : answer(503, "unknown");
}
