"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireSuperAdmin, type AppRole } from "@/server/auth/roles";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ASSIGNABLE_ROLES = new Set([
  "admin",
  "moderator",
  "finance_admin",
  "support_admin",
  "kyc_admin",
  "catalog_admin",
  "associate",
]);

export async function setAdminMemberRoleAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();

  const userId = String(formData.get("userId") ?? "");
  const role = String(formData.get("role") ?? "");
  if (!UUID_RE.test(userId) || (role !== "none" && !ASSIGNABLE_ROLES.has(role))) {
    throw new Error("Attribution de rôle invalide.");
  }

  const supabase = await createSupabaseServerClient();
  const rpc = supabase.rpc.bind(supabase) as unknown as (name: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
  const { error } = await rpc("admin_set_member_role", {
    p_user_id: userId,
    p_role: role === "none" ? null : role as AppRole,
    p_note: "Gestion des rôles depuis le centre de pilotage Super Admin",
  });

  if (error) {
    const code = error.message.includes("super_admin_protected")
      ? "Un Super Admin ne peut pas être modifié depuis cette page."
      : error.message.includes("invalid_target")
        ? "Tu ne peux pas modifier ton propre accès depuis cette page."
        : "Impossible d’enregistrer ce rôle. Vérifie les droits et réessaie.";
    throw new Error(code);
  }

  revalidatePath("/admin/equipe");
  revalidatePath("/admin/utilisateurs");
  revalidatePath("/admin");
}
