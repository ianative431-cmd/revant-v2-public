"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getShopByOwnerId } from "@/server/shops/shops";

export async function submitShopCertificationRequest(): Promise<void> {
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const shop = await getShopByOwnerId(supabase, user.id);
  if (!shop) redirect("/compte/boutique/verification?error=no-shop");

  // The checked-in generated Supabase types predate this RPC. Keep the cast narrow
  // to the one new function instead of weakening the client type globally.
  const callCertificationRpc = supabase.rpc.bind(supabase) as unknown as (
    functionName: "submit_shop_certification_request"
  ) => PromiseLike<{ data: string | null; error: { message: string } | null }>;
  const { data, error } = await callCertificationRpc("submit_shop_certification_request");

  if (error) {
    const message = error.message ?? "";
    if (message.includes("seller_kyc_required")) redirect("/compte/boutique/verification?error=kyc");
    if (message.includes("shop_not_active")) redirect("/compte/boutique/verification?error=inactive");
    if (message.includes("already_pending")) redirect("/compte/boutique/verification?error=pending");
    if (message.includes("already_certified")) redirect("/compte/boutique/verification?error=certified");
    if (message.includes("forbidden")) redirect("/connexion");
    redirect("/compte/boutique/verification?error=request");
  }

  revalidatePath("/compte/boutique/verification");
  revalidatePath("/compte/boutique");
  revalidatePath("/admin/certification");
  revalidatePath("/shop/[slug]", "page");
  revalidatePath("/boutiques");
  revalidatePath("/");
  redirect("/compte/boutique/verification?request=" + (data === "auto_approved" ? "automatic" : "pending"));
}
