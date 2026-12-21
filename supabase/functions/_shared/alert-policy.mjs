const types = {
  order: "orders",
  payment: "payments",
  payout: "payouts",
  message: "messages",
  delivery: "deliveries",
  promotion: "promotions",
};
const allowed = new Set([
  ...Object.values(types),
  "security",
  "system",
  "shop_updates",
  "team_tasks",
  "support",
  "kyc",
  "referrals",
  "delivery_assignments",
  "delivery_pickups",
  "delivery_completed",
  "delivery_issues",
]);
const urgent = new Set([
  "orders",
  "messages",
  "deliveries",
  "delivery_assignments",
  "delivery_pickups",
  "delivery_issues",
  "security",
  "payments",
]);

/** Shared by the Edge dispatcher and the native relay. Never elevate a marketing alert. */
export function alertPolicy(type, data, preferences, id) {
  const kind = typeof data.kind === "string" ? data.kind : "";
  const requested = data.category;
  const category =
    type === "promotion" || requested === "promotion"
      ? "promotions"
      : allowed.has(requested)
        ? requested
        : kind === "delivery_request"
          ? "delivery_assignments"
          : kind.startsWith("support_ticket") || kind === "dispute_case"
            ? "support"
            : ["new_order", "order_created", "marketplace_sale"].includes(kind)
              ? "orders"
              : Object.hasOwn(types, type)
                ? types[type]
                : allowed.has(type)
                  ? type
                  : "system";
  const requiresConsent = category === "promotions" || category === "referrals";
  const enabled =
    preferences?.web_push_enabled !== false &&
    (requiresConsent ? preferences?.[category] === true : preferences?.[category] !== false);
  const thread =
    category === "messages" ? data.conversation_id : category === "orders" ? data.order_id : null;
  const tag =
    "revant-" +
    category +
    "-" +
    (typeof thread === "string" && /^[a-f0-9-]{36}$/i.test(thread) ? thread : id);
  return { category, enabled, tag, urgent: urgent.has(category) };
}

// Les textes privés restent dans le centre de notifications après authentification.
export function lockScreenText(notification) {
  if (notification.type === "message" || notification.data?.category === "messages")
    return { title: "Nouveau message", body: "Ouvre Revant pour lire la conversation." };
  if (notification.data?.kind === "delivery_code")
    return {
      title: "Code de remise disponible",
      body: "Ouvre le centre de notifications de Revant pour consulter ton code.",
    };
  return {
    title: String(notification.title ?? "Revant").slice(0, 90),
    body: String(notification.body ?? "").slice(0, 240),
  };
}

// Safe to keep in the user's own test notification. Never retain endpoints,
// provider responses, tokens or the notification payload in this receipt.
export function pushTestResult(web, expo, relay) {
  const accepted = [];
  if (web?.sent > 0) accepted.push("web");
  if (expo?.sent > 0) accepted.push("expo");
  if (relay?.android?.accepted > 0) accepted.push("android");
  if (relay?.apple?.accepted > 0) accepted.push("apple");
  const expired = web?.expired > 0 || expo?.expired > 0;
  const failed = [web, expo, relay?.android, relay?.apple].some((r) => r?.failed > 0 || r?.error);
  return { accepted, expired, failed: Boolean(failed || relay?.error) };
}
