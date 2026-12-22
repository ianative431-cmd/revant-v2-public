"use server";

import { checkoutRoute, isCheckoutProductId } from "@/lib/checkout-route.mjs";
import { deliveryCity } from "@/lib/niger.mjs";
import {
  createGuestOrderTrackingToken,
  hashGuestTrackingToken,
} from "@/server/orders/guest-token.mjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkGuestCheckoutRateLimit, normalizeGuestCart, UUID_V4_PATTERN, createBatch, type GuestCartLine, type GuestOrderRpc } from "./guest-batch";

function checkoutErrorUrl(items: GuestCartLine[], code: string): string {
  const params = new URLSearchParams({
    items: JSON.stringify(items.map((item) => ({
      productId: item.product_id,
      quantity: item.quantity,
      variantLabel: item.variant_label,
    }))),
    erreur: code,
  });
  return `/commande/panier?${params.toString()}`;
}

export async function createGuestOrder(formData: FormData): Promise<never> {
  const productId = String(formData.get("productId") ?? "").trim();
  const quantity = Number(formData.get("quantity") ?? "1");
  const variantLabel = String(formData.get("variantLabel") ?? "").trim() || null;
  const idempotencyKey = String(formData.get("idempotencyKey") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const city = deliveryCity(formData);
  const address = String(formData.get("address") ?? "").trim();
  const website = String(formData.get("website") ?? "").trim();

  if (!isCheckoutProductId(productId) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99 || !UUID_V4_PATTERN.test(idempotencyKey) || name.length < 2 || name.length > 100 || phone.length < 8 || phone.length > 24 || city.length < 2 || city.length > 100 || address.length < 5 || address.length > 300) {
    redirect(checkoutRoute(productId, quantity, variantLabel, "validation"));
  }

  if (variantLabel !== null && variantLabel.length > 50) {
    redirect(checkoutRoute(productId, quantity, variantLabel, "variant"));
  }

  if (!(await checkGuestCheckoutRateLimit(phone))) {
    redirect(checkoutRoute(productId, quantity, variantLabel, "commande"));
  }

  const tokenSecret = process.env.GUEST_ORDER_TOKEN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!tokenSecret || tokenSecret.length < 32) {
    redirect(checkoutRoute(productId, quantity, variantLabel, "commande"));
  }
  const token = createGuestOrderTrackingToken(idempotencyKey, quantity, tokenSecret, variantLabel);
  const tokenHash = hashGuestTrackingToken(token);
  const sessionSupabase = await createSupabaseServerClient();
  const { data: { user } } = await sessionSupabase.auth.getUser();
  const supabase = createSupabaseAdminClient();
  const guestRpc = supabase as unknown as GuestOrderRpc;
  const { data, error } = await guestRpc.rpc("create_guest_order", {
    p_product_id: productId,
    p_guest_name: name,
    p_guest_phone: phone,
    p_guest_city: city,
    p_guest_address: address,
    p_tracking_token_hash: tokenHash,
    p_website: website,
    p_idempotency_key: idempotencyKey,
    p_buyer_id: user?.id ?? null,
    p_quantity: quantity,
    p_variant_label: variantLabel,
  });

  if (error || !data?.order_number) {
    const code = error?.message.includes("product unavailable") ? "stock" : error?.message.includes("variant") ? "variant" : "commande";
    redirect(checkoutRoute(productId, quantity, variantLabel, code));
  }

  const cookieStore = await cookies();
  cookieStore.set(`revant_guest_${data.order_number}`, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/commande/confirmation",
    maxAge: 60 * 60 * 24 * 30,
  });
  revalidatePath("/");
  redirect(`/commande/confirmation?numero=${encodeURIComponent(data.order_number)}`);
}

export async function createGuestOrderBatch(formData: FormData): Promise<never> {
  const items = normalizeGuestCart(String(formData.get("items") ?? ""));
  const idempotencyKey = String(formData.get("idempotencyKey") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const city = deliveryCity(formData);
  const address = String(formData.get("address") ?? "").trim();
  const website = String(formData.get("website") ?? "").trim();

  if (!items) redirect("/commande/panier");
  if (!UUID_V4_PATTERN.test(idempotencyKey) || name.length < 2 || name.length > 100 || phone.length < 8 || phone.length > 24 || city.length < 2 || city.length > 100 || address.length < 5 || address.length > 300) {
    redirect(checkoutErrorUrl(items, "validation"));
  }

  if (!(await checkGuestCheckoutRateLimit(phone))) {
    redirect(checkoutErrorUrl(items, "commande"));
  }

  const tokenSecret = process.env.GUEST_ORDER_TOKEN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!tokenSecret || tokenSecret.length < 32) {
    redirect(checkoutErrorUrl(items, "commande"));
  }
  const sessionSupabase = await createSupabaseServerClient();
  const { data: { user } } = await sessionSupabase.auth.getUser();
  const {data, error, token} = await createBatch({
    items, idempotencyKey, tokenSecret, name, phone, city, address, website, buyerId:user?.id ?? null
  });

  if (error || !data?.order_number) {
    const message = error?.message ?? "";
    const code = message.includes("product unavailable") ? "stock"
      : message.includes("variant") ? "variant"
      : message.includes("mixed_shop") || message.includes("mixed_currency") ? "validation"
      : "commande";
    redirect(checkoutErrorUrl(items, code));
  }

  const cookieStore = await cookies();
  cookieStore.set(`revant_guest_${data.order_number}`, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/commande/confirmation",
    maxAge: 60 * 60 * 24 * 30,
  });
  revalidatePath("/");
  redirect(`/commande/confirmation?numero=${encodeURIComponent(data.order_number)}`);
}
