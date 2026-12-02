"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type PublishResult =
  | { ok: true }
  | { ok: false; reason: "invalid" | "unauthenticated" | "not-owner" | "shop-not-active" | "not-pending" | "failed" };

/**
 * Publishes a newly created product after its photos have been saved.
 * The service-role client is used only after verifying the current user,
 * shop ownership, active shop status and product scope.
 */
export async function publishNewProductAction(
  productId: string,
  shopId: string,
): Promise<PublishResult> {
  if (!UUID_RE.test(productId) || !UUID_RE.test(shopId)) {
    return { ok: false, reason: "invalid" };
  }

  const sessionClient = await createSupabaseServerClient();
  const { data: authData, error: authError } = await sessionClient.auth.getUser();
  const user = authData.user;
  if (authError || !user) return { ok: false, reason: "unauthenticated" };

  const admin = createSupabaseAdminClient();
  const { data: shop, error: shopError } = await admin
    .from("shops")
    .select("id, owner_id, status")
    .eq("id", shopId)
    .maybeSingle();

  if (shopError || !shop) return { ok: false, reason: "failed" };
  if (shop.owner_id !== user.id) return { ok: false, reason: "not-owner" };
  if (shop.status !== "active") return { ok: false, reason: "shop-not-active" };

  const { data: product, error: productError } = await admin
    .from("products")
    .select("id, shop_id, status")
    .eq("id", productId)
    .eq("shop_id", shopId)
    .maybeSingle();

  if (productError || !product) return { ok: false, reason: "failed" };
  if (product.status !== "pending") return { ok: false, reason: "not-pending" };

  // The database trigger clears moderation_required on this privileged
  // pending -> active transition. The service-role key never reaches the browser.
  const { data: published, error: publishError } = await admin
    .from("products")
    .update({ status: "active" })
    .eq("id", productId)
    .eq("shop_id", shopId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (publishError || !published) return { ok: false, reason: "failed" };

  revalidatePath("/");
  revalidatePath("/compte/boutique/produits");
  revalidatePath("/boutiques");
  revalidatePath("/produit/" + productId);
  return { ok: true };
}
