"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type PublishResult =
  | { ok: true }
  | { ok: false; reason: "invalid" | "unauthenticated" | "not-owner" | "shop-unavailable" | "not-pending" | "failed" };

/**
 * Photo insertion publishes the listing in Postgres. Confirm the result and
 * refresh the catalog, retrying an interrupted submission under the seller's
 * own RLS permissions. A second call for a live listing is a no-op.
 */
export async function publishNewProductAction(
  productId: string,
  shopId: string,
): Promise<PublishResult> {
  if (!UUID_RE.test(productId) || !UUID_RE.test(shopId)) {
    return { ok: false, reason: "invalid" };
  }

  const client = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return { ok: false, reason: "unauthenticated" };

  const { data: shop, error: shopError } = await client
    .from("shops")
    .select("id, owner_id, status, slug")
    .eq("id", shopId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (shopError) return { ok: false, reason: "failed" };
  if (!shop || shop.owner_id !== user.id) return { ok: false, reason: "not-owner" };
  if (!["active", "draft", "pending"].includes(shop.status)) {
    return { ok: false, reason: "shop-unavailable" };
  }

  const readListing = () => client
    .from("products")
    .select("status")
    .eq("id", productId)
    .eq("shop_id", shopId)
    .maybeSingle();

  const { data: product, error } = await readListing();
  if (error || !product) return { ok: false, reason: "failed" };

  if (product.status === "pending") {
    const { error: retryError } = await client
      .from("products")
      .update({ status: "active" })
      .eq("id", productId)
      .eq("shop_id", shopId)
      .eq("status", "pending");
    if (retryError || (await readListing()).data?.status !== "active") {
      return { ok: false, reason: "failed" };
    }
  } else if (product.status !== "active") {
    return { ok: false, reason: "not-pending" };
  }

  revalidatePath("/");
  revalidatePath("/compte/boutique");
  revalidatePath("/compte/boutique/produits");
  revalidatePath("/boutiques");
  revalidatePath("/shop/" + shop.slug);
  revalidatePath("/produit/" + productId);
  return { ok: true };
}
