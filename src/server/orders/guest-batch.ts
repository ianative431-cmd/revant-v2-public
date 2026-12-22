import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isCheckoutProductId } from "@/lib/checkout-route.mjs";
import {
  createGuestCartTrackingToken,
  hashGuestTrackingToken,
} from "./guest-token.mjs";
import {
  checkRateLimit,
  getClientIdentifier,
} from "@/server/security/rate-limit";

export type GuestOrderRpc = {
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<{
    data: { order_id: string; order_number: string } | null;
    error: { message: string } | null;
  }>;
};

export type GuestCartLine = {
  product_id: string;
  quantity: number;
  variant_label: string | null;
};

export const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizeGuestCart(raw: string): GuestCartLine[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 20)
      return null;
    const items = parsed.map((entry): GuestCartLine | null => {
      if (!entry || typeof entry !== "object") return null;
      const value = entry as Record<string, unknown>;
      const productId = String(
        value.product_id ?? value.productId ?? value.id ?? "",
      ).trim();
      const quantity = Number(value.quantity);
      const variant = value.variant_label ?? value.variantLabel ?? null;
      const variantLabel =
        variant === null ||
        variant === undefined ||
        String(variant).trim() === ""
          ? null
          : String(variant).trim();
      if (
        !isCheckoutProductId(productId) ||
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        quantity > 99
      )
        return null;
      if (variantLabel !== null && variantLabel.length > 50) return null;
      return {
        product_id: productId.toLowerCase(),
        quantity,
        variant_label: variantLabel,
      };
    });
    if (items.some((item) => item === null)) return null;
    const normalized = items as GuestCartLine[];
    const keys = normalized.map(
      (item) => `${item.product_id}::${item.variant_label ?? ""}`,
    );
    if (new Set(keys).size !== keys.length) return null;
    return normalized.sort(
      (a, b) =>
        a.product_id.localeCompare(b.product_id) ||
        (a.variant_label ?? "").localeCompare(b.variant_label ?? ""),
    );
  } catch {
    return null;
  }
}

export async function checkGuestCheckoutRateLimit(
  phone: string,
): Promise<boolean> {
  const normalizedPhone = phone.replace(/[^0-9]/g, "");
  const phoneKey = createHash("sha256").update(normalizedPhone).digest("hex");
  const ip = await getClientIdentifier();
  const checks: Promise<boolean>[] = [
    checkRateLimit(`guest-checkout:phone:${phoneKey}`, 3, 3600),
  ];
  if (ip && ip !== "unknown") {
    const ipKey = createHash("sha256").update(ip).digest("hex");
    checks.push(checkRateLimit(`guest-checkout:ip:${ipKey}`, 10, 900));
  }
  const allowed = await Promise.all(checks);
  return allowed.every(Boolean);
}

export async function createBatch({
  items,
  idempotencyKey,
  tokenSecret,
  name,
  phone,
  city,
  address,
  website,
  buyerId,
}: {
  items: GuestCartLine[];
  idempotencyKey: string;
  tokenSecret: string;
  name: string;
  phone: string;
  city: string;
  address: string;
  website: string;
  buyerId: string | null;
}) {
  const cartFingerprint = createHash("sha256")
    .update(JSON.stringify(items))
    .digest("hex");
  const token = createGuestCartTrackingToken(
    idempotencyKey,
    cartFingerprint,
    tokenSecret,
  );
  const tokenHash = hashGuestTrackingToken(token);
  const supabase = createSupabaseAdminClient();
  const guestRpc = supabase as unknown as GuestOrderRpc;
  const { data, error } = await guestRpc.rpc("create_guest_order_batch", {
    p_items: items,
    p_guest_name: name,
    p_guest_phone: phone,
    p_guest_city: city,
    p_guest_address: address,
    p_tracking_token_hash: tokenHash,
    p_website: website,
    p_idempotency_key: idempotencyKey,
    p_buyer_id: buyerId,
  });

  return { data, error, token };
}
