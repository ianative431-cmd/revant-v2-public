import "server-only";
import { postToApple } from "@/server/notifications/apns-http2";

import { createSign } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export type AppleNotificationCategory =
  | "orders"
  | "payments"
  | "messages"
  | "deliveries"
  | "promotions"
  | "security"
  | "system"
  | "payouts"
  | "shop_updates"
  | "team_tasks"
  | "support"
  | "kyc"
  | "referrals";

type LiveActivityState = {
  event: "update" | "end";
  status: string;
  detail: string;
  etaLabel: string;
  progress: number;
};

type ActivityTokenRow = { token: string; activity_id: string };

const DEFAULT_PREFERENCES: Record<AppleNotificationCategory, boolean> = {
  orders: true,
  payments: true,
  messages: true,
  deliveries: true,
  promotions: false,
  security: true,
  system: true,
  payouts: true,
  shop_updates: true,
  team_tasks: true,
  support: true,
  kyc: true,
  referrals: false,
};

function base64url(value: string) {
  return Buffer.from(value).toString("base64url");
}

function createAPNsProviderToken() {
  const teamId = process.env.APNS_TEAM_ID;
  const keyId = process.env.APNS_KEY_ID;
  const privateKey = process.env.APNS_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!teamId || !keyId || !privateKey) return null;

  const header = base64url(JSON.stringify({ alg: "ES256", kid: keyId }));
  const claims = base64url(JSON.stringify({ iss: teamId, iat: Math.floor(Date.now() / 1000) }));
  const unsignedToken = `${header}.${claims}`;
  const signer = createSign("SHA256");
  signer.update(unsignedToken);
  signer.end();
  const signature = signer.sign({ key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return `${unsignedToken}.${signature}`;
}

function apnsHost() {
  return process.env.APNS_ENVIRONMENT === "production"
    ? "https://api.push.apple.com"
    : "https://api.sandbox.push.apple.com";
}

async function createAppleAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function sendApplePushAlertToUser(
  userId: string,
  category: AppleNotificationCategory,
  title: string,
  body: string,
  data: Record<string, string> = {},
  preferenceKey?: string,
  collapseId = data.notificationId
) {
  try {
    const [admin, providerToken] = await Promise.all([
      createAppleAdminClient(),
      Promise.resolve(createAPNsProviderToken()),
    ]);
    if (!admin || !providerToken) return { configured: false };

    const { data: preferences,error: prefError } = await admin
      .from("user_notification_preferences")
      .select(`${preferenceKey ?? category},sound_enabled,web_push_enabled`)
      .eq("user_id", userId)
      .maybeSingle();
    const preferenceRecord = preferences as Record<string, boolean> | null;
    const enabled = preferenceRecord?.[preferenceKey ?? category] ?? DEFAULT_PREFERENCES[category];
    if (prefError) return {error:"preferences"};
    if (!enabled || preferenceRecord?.web_push_enabled === false) return {skipped:true};

    const { data: devices, error } = await admin
      .from("user_push_tokens")
      .select("token")
      .eq("user_id", userId);
    if (error) return {error:"devices"};
    if (!devices?.length) return {configured:true,accepted:0,failed:0};

    const bundleId = process.env.APNS_BUNDLE_ID || "ne.revant.marketplace";
    const results = await Promise.allSettled(devices.map(async (device: { token: string }) => {
      if (!/^[a-f0-9]{64}$/i.test(device.token)) return;
      const response = await postToApple(`${apnsHost()}/3/device/${device.token}`, {
        method: "POST",
        headers: {
          authorization: `bearer ${providerToken}`,
          "apns-topic": bundleId,
          "apns-push-type": "alert",
          ...(collapseId ? {"apns-collapse-id":collapseId.slice(0,64)} : {}),
          "apns-priority": "10",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          aps: { alert: { title, body }, ...(preferenceRecord?.sound_enabled === false ? {} : { sound: "default" }) },
          category,
          ...data,
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (response.status === 410) {
        await admin.from("user_push_tokens").delete().eq("user_id",userId).eq("token", device.token);
      }
      return response.ok;
    }));
    const accepted = results.filter(result => result.status === "fulfilled" && result.value).length;
    return {configured:true,accepted,failed:results.length-accepted};
  } catch (error) {
    console.error("Revant APNs alert failed", error instanceof Error ? error.message : "unknown error");
    return {error:"apns"};
  }
}

export async function sendAppleOrderAlertForBuyer(
  orderId: string,
  title: string,
  body: string
): Promise<void> {
  try {
    const admin = await createAppleAdminClient();
    if (!admin) return;
    const { data: order, error } = await admin
      .from("orders")
      .select("buyer_id,order_number")
      .eq("id", orderId)
      .maybeSingle();
    if (error || !order?.buyer_id) return;
    const { error: notificationError } = await admin.from("notifications").insert({
      user_id: order.buyer_id,
      type: "order",
      title,
      body,
      data: { kind: "order_status", order_id: orderId, order_number: String(order.order_number ?? ""), action_url: "/compte/commandes" },
    });
    if (notificationError) console.error("Revant order notification insert failed", notificationError.message);
  } catch (error) {
    console.error("Revant order alert lookup failed", error instanceof Error ? error.message : "unknown error");
  }
}

export async function sendAppleDeliveryAlertForDelivery(
  deliveryId: string,
  title: string,
  body: string
): Promise<void> {
  try {
    const admin = await createAppleAdminClient();
    if (!admin) return;
    const { data: delivery, error: deliveryError } = await admin
      .from("deliveries")
      .select("order_id")
      .eq("id", deliveryId)
      .maybeSingle();
    if (deliveryError || !delivery?.order_id) return;

    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("buyer_id,order_number")
      .eq("id", delivery.order_id)
      .maybeSingle();
    if (orderError || !order) return;

    if (order.buyer_id) {
      const { data: existing } = await admin.from("notifications")
        .select("id")
        .eq("user_id", order.buyer_id)
        .eq("type", "delivery")
        .contains("data", { delivery_id: deliveryId })
        .limit(1);
      if (!existing?.length) {
        const { error: notificationError } = await admin.from("notifications").insert({
          user_id: order.buyer_id,
          type: "delivery",
          title,
          body,
          data: { kind: "delivery_status", delivery_id: deliveryId, order_id: delivery.order_id, order_number: String(order.order_number ?? ""), action_url: "/compte/commandes" },
        });
        if (notificationError) console.error("Revant delivery notification insert failed", notificationError.message);
      }
    }

    const { data: orderItems } = await admin.from("order_items").select("shop_id").eq("order_id", delivery.order_id);
    const shopIds = [...new Set((orderItems ?? []).map((item: { shop_id: string }) => item.shop_id))];
    if (shopIds.length) {
      const { data: shops } = await admin.from("shops").select("owner_id").in("id", shopIds);
      const sellerIds = [...new Set((shops ?? []).map((shop: { owner_id: string }) => shop.owner_id).filter((id: string) => id && id !== order.buyer_id))];
      for (const sellerId of sellerIds) {
        const { data: sellerExisting } = await admin.from("notifications").select("id")
          .eq("user_id", sellerId).eq("type", "delivery")
          .contains("data", { delivery_id: deliveryId }).limit(1);
        if (!sellerExisting?.length) {
          const { error: sellerNotificationError } = await admin.from("notifications").insert({
            user_id: sellerId,
            type: "delivery",
            title: "Mise à jour d’une livraison",
            body: "Une livraison liée à votre boutique a été mise à jour. Consultez vos commandes pour suivre son évolution.",
            data: { kind: "seller_delivery_update", delivery_id: deliveryId, order_id: delivery.order_id, order_number: String(order.order_number ?? ""), action_url: "/compte/commandes" },
          });
          if (sellerNotificationError) console.error("Revant seller delivery notification insert failed", sellerNotificationError.message);
        }
      }
    }
  } catch (error) {
    console.error("Revant delivery alert lookup failed", error instanceof Error ? error.message : "unknown error");
  }
}

export async function sendAppleLiveActivityUpdateForDelivery(
  deliveryId: string,
  state: LiveActivityState
): Promise<void> {
  try {
    const admin = await createAppleAdminClient();
    const providerToken = createAPNsProviderToken();
    if (!admin || !providerToken) return;

    const { data: delivery, error: deliveryError } = await admin
      .from("deliveries")
      .select("order_id")
      .eq("id", deliveryId)
      .maybeSingle();
    if (deliveryError || !delivery?.order_id) return;

    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("buyer_id,order_number")
      .eq("id", delivery.order_id)
      .maybeSingle();
    if (orderError || !order?.buyer_id || !order.order_number) return;

    const { data: activityTokens, error: tokenError } = await admin
      .from("user_live_activity_tokens")
      .select("token,activity_id")
      .eq("user_id", order.buyer_id)
      .eq("order_reference", order.order_number);
    if (tokenError || !activityTokens?.length) return;

    const bundleId = process.env.APNS_BUNDLE_ID || "ne.revant.marketplace";
    const timestamp = Math.floor(Date.now() / 1000);
    const aps: Record<string, unknown> = {
      timestamp,
      event: state.event,
      "content-state": {
        status: state.status,
        detail: state.detail,
        etaLabel: state.etaLabel,
        progress: Math.min(Math.max(state.progress, 0), 1),
      },
    };
    if (state.event === "end") aps["dismissal-date"] = timestamp;

    await Promise.all(activityTokens.map(async (row: ActivityTokenRow) => {
      if (!/^[a-f0-9]{64}$/i.test(row.token)) return;
      const response = await postToApple(`${apnsHost()}/3/device/${row.token}`, {
        method: "POST",
        headers: {
          authorization: `bearer ${providerToken}`,
          "apns-topic": `${bundleId}.push-type.liveactivity`,
          "apns-push-type": "liveactivity",
          "apns-priority": "10",
          "apns-expiration": "0",
          "content-type": "application/json",
        },
        body: JSON.stringify({ aps }),
        signal: AbortSignal.timeout(4000),
      });

      if (response.status === 410) {
        await admin.from("user_live_activity_tokens").delete().eq("token", row.token);
      } else if (response.ok && state.event === "end") {
        await admin.from("user_live_activity_tokens").delete().eq("activity_id", row.activity_id);
      }
    }));
  } catch (error) {
    console.error("Revant Live Activity APNs update failed", error instanceof Error ? error.message : "unknown error");
  }
}
