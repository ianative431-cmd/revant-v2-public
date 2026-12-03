"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/server/auth/roles";
import { hasAal2, isTrustedSuperAdminDevice } from "@/server/auth/super-admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireTrustedSuperAdmin() {
  const user = await requireSuperAdmin();
  const authClient = await createSupabaseServerClient();
  if (!(await hasAal2(authClient)) || !(await isTrustedSuperAdminDevice(user.id))) redirect("/admin-connexion?reason=device");
}

function redirectWithError(error: string, shopId: string): never {
  redirect("/admin/certification?error=" + encodeURIComponent(error) + "&shopId=" + encodeURIComponent(shopId));
}

export async function setShopCertificationAction(formData: FormData): Promise<void> {
  await requireTrustedSuperAdmin();
  const shopId = String(formData.get("shopId") ?? "");
  const action = String(formData.get("action") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  if (!UUID_RE.test(shopId) || !["approve", "reject", "revoke"].includes(action)) redirectWithError("invalid", shopId);
  if (note.length < 5 || note.length > 500) redirectWithError("note", shopId);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_set_shop_certification", {
    p_shop_id: shopId,
    p_action: action,
    p_note: note,
  });

  if (error) {
    const message = error.message ?? "";
    if (message.includes("seller_kyc_required")) redirectWithError("kyc", shopId);
    if (message.includes("shop_not_active")) redirectWithError("inactive", shopId);
    if (message.includes("certification_request_not_found")) redirectWithError("request", shopId);
    if (message.includes("certification_not_found")) redirectWithError("missing", shopId);
    if (message.includes("forbidden")) redirect("/admin-connexion?reason=device");
    redirectWithError("save", shopId);
  }

  revalidatePath("/admin/certification");
  revalidatePath("/shop/[slug]", "page");
  revalidatePath("/boutiques");
  revalidatePath("/");
  const notice = action === "approve" ? "certified" : action === "reject" ? "rejected" : "revoked";
  redirect("/admin/certification?notice=" + notice + "&shopId=" + encodeURIComponent(shopId));
}
