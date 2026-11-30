import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.117.1";
// @ts-expect-error npm:web-push exposes CommonJS typings through Deno's npm compatibility layer.
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RENDER_APNS_URL = "https://revant-v2-ui-premium.onrender.com/api/internal/notifications/push";
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULTS: Record<string, boolean> = {
  orders: true, payments: true, payouts: true, messages: true, deliveries: true,
  promotions: false, security: true, system: true, shop_updates: true,
  team_tasks: true, support: true, kyc: true, referrals: false,
};
const PREF: Record<string, string> = {
  order: "orders", payment: "payments", payout: "payouts", message: "messages",
  delivery: "deliveries", promotion: "promotions", security: "security", system: "system",
};
const ALLOWED_CATEGORIES = new Set(Object.keys(DEFAULTS));

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function constantTimeEqual(a: string, b: string) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
  return difference === 0;
}
function safePath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  try {
    const url = new URL(value, "https://revant.invalid");
    return url.origin === "https://revant.invalid" ? url.pathname + url.search + url.hash : null;
  } catch { return null; }
}
function safeImage(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const base = new URL(SUPABASE_URL).origin;
    return url.protocol === "https:" && url.origin === base && url.pathname.includes("/storage/v1/object/public/notification-media/") ? url.toString() : null;
  } catch { return null; }
}
function categoryFor(notificationType: string, data: Record<string, unknown>) {
  const kind = typeof data.kind === "string" ? data.kind : "";
  const kindCategory = kind.startsWith("support_ticket") || kind === "dispute_case" ? "support"
    : kind === "delivery_request" ? "deliveries"
    : kind === "new_order" || kind === "order_created" ? "orders" : null;
  const requested = typeof data.category === "string" ? data.category : kindCategory ?? PREF[notificationType] ?? "system";
  return ALLOWED_CATEGORIES.has(requested) ? requested : "system";
}
async function ensureVapidKeys() {
  const { data: existing, error } = await admin.from("notification_vapid_keys")
    .select("public_key,private_key,subject").eq("id", true).maybeSingle();
  if (error) throw new Error("Impossible de lire les clés VAPID.");
  if (existing) return existing;
  const generated = webpush.generateVAPIDKeys();
  const { error: insertError } = await admin.from("notification_vapid_keys").insert({
    id: true,
    public_key: generated.publicKey,
    private_key: generated.privateKey,
    subject: "https://revant-v2-ui-premium.onrender.com",
  });
  if (insertError && insertError.code !== "23505") throw new Error("Impossible d'initialiser les clés VAPID.");
  const { data: stored, error: readError } = await admin.from("notification_vapid_keys")
    .select("public_key,private_key,subject").eq("id", true).single();
  if (readError || !stored) throw new Error("Les clés VAPID n'ont pas pu être relues.");
  return stored;
}
async function sendWebPush(userId: string, payload: Record<string, unknown>, keys: { public_key: string; private_key: string; subject: string }) {
  const { data: subscriptions, error } = await admin.from("web_push_subscriptions")
    .select("id,endpoint,p256dh,auth").eq("user_id", userId);
  if (error) return { sent: 0, failed: 1, expired: 0 };
  if (!subscriptions?.length) return { sent: 0, failed: 0, expired: 0 };
  webpush.setVapidDetails(keys.subject, keys.public_key, keys.private_key);
  const expired: string[] = [];
  let sent = 0, failed = 0;
  await Promise.all(subscriptions.map(async (subscription) => {
    try {
      await webpush.sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        JSON.stringify(payload),
        { TTL: 86400, urgency: "high" },
      );
      sent++;
    } catch (error) {
      const statusCode = Number((error as { statusCode?: number })?.statusCode ?? 0);
      if (statusCode === 404 || statusCode === 410) expired.push(subscription.id);
      else failed++;
    }
  }));
  if (expired.length) await admin.from("web_push_subscriptions").delete().in("id", expired);
  return { sent, failed, expired: expired.length };
}
async function sendExpoPush(userId: string, payload: Record<string, unknown>, soundEnabled: boolean) {
  const { data: tokens, error } = await admin.from("device_push_tokens")
    .select("id,token,provider").eq("user_id", userId).eq("is_active", true);
  if (error) return { sent: 0, failed: 1, expired: 0 };
  const expo = (tokens ?? []).filter((token) => token.provider === "expo" && String(token.token).startsWith("ExponentPushToken["));
  if (!expo.length) return { sent: 0, failed: 0, expired: 0 };
  let sent = 0, failed = 0;
  const expired: string[] = [];
  for (let offset = 0; offset < expo.length; offset += 100) {
    const batch = expo.slice(offset, offset + 100);
    const messages = batch.map((token) => ({
      to: token.token,
      title: String(payload.title ?? "Revant"),
      body: String(payload.body ?? ""),
      data: payload.data,
      priority: "high",
      ...(soundEnabled ? { sound: "default" } : {}),
    }));
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(messages),
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) { failed += batch.length; continue; }
      const result = await response.json().catch(() => ({}));
      const tickets = Array.isArray(result.data) ? result.data : [];
      batch.forEach((token, index) => {
        const ticket = tickets[index];
        if (ticket?.status === "ok") sent++;
        else {
          failed++;
          if (ticket?.details?.error === "DeviceNotRegistered") expired.push(token.id);
        }
      });
    } catch { failed += batch.length; }
  }
  if (expired.length) await admin.from("device_push_tokens").update({ is_active: false, updated_at: new Date().toISOString() }).in("id", expired);
  return { sent, failed, expired: expired.length };
}

Deno.serve(async (request: Request) => {
  try {
    if (request.method === "GET") {
      const keys = await ensureVapidKeys();
      return json({ publicKey: keys.public_key });
    }
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

    const { data: secretData, error: secretError } = await admin.rpc("get_notification_push_secrets");
    if (secretError) return json({ error: "Webhook authentication unavailable" }, 503);
    const expectedSecret = String(record(secretData).revant_notification_push_secret ?? "");
    const suppliedSecret = (request.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!expectedSecret || !constantTimeEqual(suppliedSecret, expectedSecret)) return json({ error: "Unauthorized" }, 401);

    const body = record(await request.json().catch(() => ({})));
    const notificationId = String(body.notification_id ?? "");
    if (!UUID_RE.test(notificationId)) return json({ error: "Invalid notification id" }, 400);

    const { data: notification, error: notificationError } = await admin.from("notifications")
      .select("id,user_id,type,title,body,data").eq("id", notificationId).maybeSingle();
    if (notificationError) return json({ error: "Notification lookup failed" }, 500);
    if (!notification) return json({ skipped: true, reason: "not_found" });

    const { data: preferences, error: preferenceError } = await admin.from("user_notification_preferences")
      .select("orders,payments,payouts,messages,deliveries,promotions,security,system,shop_updates,team_tasks,support,kyc,referrals,web_push_enabled,sound_enabled")
      .eq("user_id", notification.user_id).maybeSingle();
    if (preferenceError) return json({ error: "Preference lookup failed" }, 500);

    const data = record(notification.data);
    const category = categoryFor(notification.type, data);
    const enabled = (preferences as Record<string, boolean> | null)?.[category] ?? DEFAULTS[category] ?? true;
    if (!enabled || preferences?.web_push_enabled === false) return json({ skipped: true, reason: "preferences" });

    const target = safePath(data.action_url) ?? (notification.type === "message" ? "/messages"
      : notification.type === "order" || notification.type === "delivery" ? "/compte/commandes" : "/compte/notifications");
    const imageUrl = safeImage(data.image_url);
    const accentColor = typeof data.accent_color === "string" && /^#[0-9A-Fa-f]{6}$/.test(data.accent_color) ? data.accent_color : undefined;
    const actionLabel = typeof data.action_label === "string" ? data.action_label.slice(0, 24) : undefined;
    const pushPayload: Record<string, unknown> = {
      title: String(notification.title ?? "Revant").slice(0, 90),
      body: String(notification.body ?? "").slice(0, 240),
      icon: "/images/logo-revant-officiel-192.png",
      badge: "/images/logo-revant-officiel-192.png",
      ...(imageUrl ? { image: imageUrl } : {}),
      tag: "revant-" + notification.id,
      silent: preferences?.sound_enabled === false,
      data: {
        url: target,
        notificationId: notification.id,
        ...(typeof data.order_id === "string" ? { orderId: data.order_id } : {}),
        ...(imageUrl ? { imageUrl } : {}),
        ...(accentColor ? { accentColor } : {}),
        ...(actionLabel ? { actionLabel } : {}),
      },
      ...(actionLabel ? { actions: [{ action: "open", title: actionLabel }] } : {}),
    };

    const keys = await ensureVapidKeys();
    const apnsPromise = fetch(RENDER_APNS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + expectedSecret },
      body: JSON.stringify({ notification_id: notification.id, apns_only: true }),
      signal: AbortSignal.timeout(7000),
    }).then((response) => response.ok).catch(() => false);

    const [webPush, expoPush, apnsRequested] = await Promise.all([
      sendWebPush(notification.user_id, pushPayload, keys),
      sendExpoPush(notification.user_id, pushPayload, preferences?.sound_enabled !== false),
      apnsPromise,
    ]);
    return json({ processed: true, webPush, expoPush, apnsRequested });
  } catch (error) {
    console.error("Revant notification dispatch failed", error);
    return json({ error: "Notification dispatch failed" }, 500);
  }
});
