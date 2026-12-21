import { describePushTest, pushReadiness } from "@/lib/push-readiness.mjs";
import { env } from "@/lib/env";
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
  const count = { count: "exact", head: true } as const;
  const [android, apple, web, expo] = await Promise.all([
    admin.from("android_push_tokens").select("user_id", count).eq("user_id", user.id),
    admin.from("user_push_tokens").select("user_id", count).eq("user_id", user.id).eq("platform", "ios"),
    admin.from("web_push_subscriptions").select("user_id", count).eq("user_id", user.id),
    admin
      .from("device_push_tokens")
      .select("user_id", count)
      .eq("user_id", user.id)
      .eq("provider", "expo")
      .eq("is_active", true),
  ]);
  const fcm = env.firebase();
  const relay = !!process.env.NOTIFICATION_WEBHOOK_SECRET;
  const readiness = pushReadiness(
    { android: android.count, apple: apple.count, web: web.count, expo: expo.count },
    relay && !!(fcm.project && fcm.email && fcm.key),
    relay && !!(process.env.APNS_TEAM_ID && process.env.APNS_KEY_ID && process.env.APNS_PRIVATE_KEY),
  );
  if (!readiness.ok) return Response.json({ error: readiness.message }, { status: 409 });
  const { data: test, error: insertError } = await admin
    .from("notifications")
    .insert({
      user_id: user.id,
      type: "system",
      title: "Test Revant",
      body: "Tu as demandé un test de notification sur tes appareils.",
      data: { kind: "push_test", category: "system", action_url: "/compte/notifications" },
    })
    .select("id")
    .single();
  if (insertError || !test) return Response.json({ error: "Impossible de créer le test." }, { status: 503 });
  return Response.json({ queued: true, id: test.id, message: readiness.message }, { status: 202 });
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
    return Response.json({ error: "Référence invalide." }, { status: 400 });
  const user = await requireUserWithLegalConsent();
  const { data: test, error } = await createSupabaseAdminClient()
    .from("notifications")
    .select("data")
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("type", "system")
    .maybeSingle();
  if (error) return Response.json({ error: "Suivi indisponible." }, { status: 503 });
  const payload = test?.data as Record<string, unknown> | undefined;
  if (payload?.kind !== "push_test") return Response.json({ error: "Test introuvable." }, { status: 404 });
  return Response.json(
    { message: describePushTest(payload.push_result) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
