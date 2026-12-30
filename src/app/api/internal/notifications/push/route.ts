import { requireOpenService } from "@/server/security/gate";
import { alertPolicy, lockScreenText } from "../../../../../../supabase/functions/_shared/alert-policy.mjs";
import { sendAndroidPush } from "@/server/notifications/firebase";
import { Buffer } from "node:buffer";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendWebPushNotification, type WebPushSubscription } from "@/server/notifications/web-push";
import {
  sendApplePushAlertToUser,
  type AppleNotificationCategory,
} from "@/server/services/notifications/apple-live-activity";
export const dynamic = "force-dynamic";
const APPLE_CATEGORY: Record<string, AppleNotificationCategory> = {
  order: "orders",
  payment: "payments",
  payout: "payouts",
  message: "messages",
  delivery: "deliveries",
  promotion: "promotions",
  security: "security",
  system: "system",
  orders: "orders",
  payments: "payments",
  payouts: "payouts",
  messages: "messages",
  deliveries: "deliveries",
  delivery_assignments: "deliveries",
  delivery_pickups: "deliveries",
  delivery_completed: "deliveries",
  delivery_issues: "deliveries",
  promotions: "promotions",
  shop_updates: "shop_updates",
  team_tasks: "team_tasks",
  support: "support",
  kyc: "kyc",
  referrals: "referrals",
};
function authorized(req: Request) {
  const expected = process.env.NOTIFICATION_WEBHOOK_SECRET,
    provided = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!expected || !provided) return false;
  const a = Buffer.from(expected),
    b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}
function rec(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
function path(v: unknown) {
  if (typeof v !== "string" || !v.startsWith("/") || v.startsWith("//") || v.includes("\\")) return null;
  try {
    const u = new URL(v, "https://revant.invalid");
    return u.origin === "https://revant.invalid" ? u.pathname + u.search + u.hash : null;
  } catch {
    return null;
  }
}
function image(v: unknown) {
  if (typeof v !== "string") return undefined;
  try {
    const u = new URL(v),
      base = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";
    return u.protocol === "https:" &&
      u.origin === base &&
      u.pathname.includes("/storage/v1/object/public/notification-media/")
      ? u.toString()
      : undefined;
  } catch {
    return undefined;
  }
}
export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  const parsedBody = rec(body);
  const id = typeof parsedBody.notification_id === "string" ? parsedBody.notification_id : "";
  const nativeOnly = parsedBody.native_only === true || parsedBody.apns_only === true;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    return NextResponse.json({ error: "Notification invalide." }, { status: 400 });
  const admin = createSupabaseAdminClient();
  const { data: n, error: nErr } = await admin
    .from("notifications")
    .select("id,user_id,type,title,body,data")
    .eq("id", id)
    .maybeSingle();
  if (nErr) return NextResponse.json({ error: "Lecture impossible." }, { status: 500 });
  if (!n) return NextResponse.json({ skipped: true });
  const { data: p, error: pErr } = await admin
    .from("user_notification_preferences")
    .select(
      "orders,payments,payouts,messages,deliveries,delivery_assignments,delivery_pickups,delivery_completed,delivery_issues,promotions,security,system,shop_updates,team_tasks,support,kyc,referrals,web_push_enabled,sound_enabled",
    )
    .eq("user_id", n.user_id)
    .maybeSingle();
  if (pErr) return NextResponse.json({ error: "Préférences indisponibles." }, { status: 500 });
  const d = rec(n.data);
  const policy = alertPolicy(n.type, d, p, n.id);
  const key = String(policy.category);
  const webPushEnabled = policy.enabled;
  if (!webPushEnabled) return NextResponse.json({ skipped: true, reason: "preferences" });
  const { data: subs, error: sErr } =
    nativeOnly || !webPushEnabled
      ? { data: [], error: null }
      : await admin.from("web_push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id", n.user_id);
  const target =
      d.kind === "delivery_code"
        ? "/compte/notifications"
        : (path(d.action_url) ??
          (n.type === "message"
            ? "/messages"
            : n.type === "order" || n.type === "delivery"
              ? "/compte/commandes"
              : "/compte/notifications")),
    img = image(d.image_url);
  let delivered = 0,
    failed = 0;
  const expired: string[] = [];
  if (sErr) return NextResponse.json({ error: "Appareils indisponibles." }, { status: 500 });
  const payload = {
    ...lockScreenText(n),
    icon: "/images/logo-revant-officiel-192.png",
    badge: "/images/logo-revant-officiel-192.png",
    ...(img ? { image: img } : {}),
    tag: policy.tag,
    silent: p?.sound_enabled === false,
    data: { url: target, notificationId: n.id },
    ...(typeof d.action_label === "string" && d.action_label.trim()
      ? { actions: [{ action: "open", title: d.action_label.slice(0, 24) }] }
      : {}),
  };
  if (!nativeOnly && subs?.length) {
    await requireOpenService();
    const results = await Promise.allSettled(
      subs.map(async (row) => ({
        id: row.id,
        ...(await sendWebPushNotification(
          { endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth } satisfies WebPushSubscription,
          payload,
        )),
      })),
    );
    for (const result of results) {
      if (result.status === "rejected") {
        failed++;
        continue;
      }
      if (result.value.expired) expired.push(result.value.id);
      if (result.value.ok) delivered++;
      else failed++;
    }
    if (expired.length) await admin.from("web_push_subscriptions").delete().in("id", expired);
  }
  const appleCategory = APPLE_CATEGORY[key] ?? "system";
  const appleData: Record<string, string> = { url: target, notificationId: n.id };
  if (typeof d.order_id === "string") appleData.orderId = d.order_id;
  if (img) appleData.imageUrl = img;
  if (typeof d.accent_color === "string") appleData.accentColor = d.accent_color;
  if (typeof d.action_label === "string") appleData.actionLabel = d.action_label;
  await requireOpenService();
  const appleDispatch = sendApplePushAlertToUser(
    n.user_id,
    appleCategory,
    payload.title,
    payload.body,
    appleData,
    key,
    policy.tag,
  );
  const androidDispatch = sendAndroidPush(n.user_id, payload, policy.urgent).catch(() => ({ failed: 1 }));
  const [apple, android] = await Promise.all([appleDispatch, androidDispatch]);
  return NextResponse.json({ delivered, failed, expired: expired.length, apple, android });
}
