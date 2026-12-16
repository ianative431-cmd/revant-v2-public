import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { checkRateLimit } from "@/server/security/rate-limit";

// Fixed recipient, fixed contents. No user-supplied audience, link, or message.
export async function POST(request: Request) {
  if (
    request.headers.get("x-revant-action") !== "test-push" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    return Response.json({ error: "Requête refusée." }, { status: 403 });
  }
  const user = await requireUserWithLegalConsent();
  if (!(await checkRateLimit("notification-test:" + user.id, 2, 300))) {
    return Response.json({ error: "Limite de tests atteinte. Réessaie dans cinq minutes." }, { status: 429 });
  }
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("user_notification_preferences")
    .select("web_push_enabled,system")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return Response.json({ error: "Préférences indisponibles." }, { status: 503 });
  if (data?.web_push_enabled === false || data?.system === false) {
    return Response.json(
      { error: "Active et enregistre « Notifications push » et « Informations Revant » avant le test." },
      { status: 409 },
    );
  }
  const { error: insertError } = await admin.from("notifications").insert({
    user_id: user.id,
    type: "system",
    title: "Test Revant",
    body: "Tu as demandé un test de notification sur tes appareils.",
    data: { kind: "push_test", category: "system", action_url: "/compte/notifications" },
  });
  if (insertError) return Response.json({ error: "Impossible de créer le test." }, { status: 503 });
  return Response.json({ queued: true }, { status: 202 });
}
