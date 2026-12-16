import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { isAllowedWebPushEndpoint } from "@/server/notifications/web-push";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const user = await requireUserWithLegalConsent();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  const value =
    body && typeof body === "object" && "subscription" in body
      ? (body as { subscription: unknown }).subscription
      : null;
  if (!value || typeof value !== "object")
    return NextResponse.json({ error: "Abonnement manquant." }, { status: 400 });
  const sub = value as Record<string, unknown>,
    keys = sub.keys && typeof sub.keys === "object" ? (sub.keys as Record<string, unknown>) : {};
  const endpoint = typeof sub.endpoint === "string" ? sub.endpoint : "",
    p256dh = typeof keys.p256dh === "string" ? keys.p256dh : "",
    auth = typeof keys.auth === "string" ? keys.auth : "";
  const expiration = typeof sub.expirationTime === "number" ? sub.expirationTime : null;
  const deviceLabel =
    body && typeof body === "object" && "deviceLabel" in body
      ? String((body as { deviceLabel: unknown }).deviceLabel).slice(0, 80)
      : null;
  if (
    !isAllowedWebPushEndpoint(endpoint) ||
    !/^[A-Za-z0-9_-]{80,120}$/.test(p256dh) ||
    !/^[A-Za-z0-9_-]{16,64}$/.test(auth)
  )
    return NextResponse.json({ error: "Abonnement invalide." }, { status: 400 });
  const admin = createSupabaseAdminClient();
  if (body && typeof body === "object" && "checkOnly" in body && body.checkOnly === true) {
    const { data, error } = await admin
      .from("web_push_subscriptions")
      .select("id")
      .eq("user_id", user.id)
      .eq("endpoint", endpoint)
      .eq("p256dh", p256dh)
      .eq("auth", auth)
      .maybeSingle();
    if (error) return NextResponse.json({ error: "Vérification impossible." }, { status: 503 });
    return NextResponse.json({ registered: !!data }, { headers: { "Cache-Control": "no-store" } });
  }
  if (
    expiration !== null &&
    (!Number.isFinite(expiration) || expiration <= Date.now() || expiration > 8640000000000000)
  )
    return NextResponse.json({ error: "Abonnement expiré." }, { status: 400 });
  const { error } = await admin
    .from("web_push_subscriptions")
    .upsert(
      {
        user_id: user.id,
        endpoint,
        p256dh,
        auth,
        device_label: deviceLabel,
        expiration_time: expiration ? new Date(expiration).toISOString() : null,
        last_seen_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "endpoint" },
    );
  if (error) return NextResponse.json({ error: "Impossible d’enregistrer cet appareil." }, { status: 500 });
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
export async function DELETE(request: Request) {
  const user = await requireUserWithLegalConsent();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  const endpoint =
    body && typeof body === "object" && "endpoint" in body
      ? String((body as { endpoint: unknown }).endpoint)
      : "";
  if (!isAllowedWebPushEndpoint(endpoint))
    return NextResponse.json({ error: "Endpoint invalide." }, { status: 400 });
  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("web_push_subscriptions")
    .delete()
    .eq("user_id", user.id)
    .eq("endpoint", endpoint);
  if (error) return NextResponse.json({ error: "Impossible de désactiver cet appareil." }, { status: 500 });
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
