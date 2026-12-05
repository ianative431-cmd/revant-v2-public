"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminTeamOwner } from "@/server/auth/roles";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED = new Set([
  "users.view", "users.manage", "products.view", "products.manage",
  "shops.view", "shops.manage", "catalog.manage", "support.manage",
  "whatsapp.manage", "marketing.manage",
]);

function readPermissionKeys(formData: FormData): string[] {
  const values = formData.getAll("permissionKeys").map((value) => String(value));
  const unique = [...new Set(values)];
  if (unique.length === 0 || unique.some((value) => !ALLOWED.has(value))) {
    throw new Error("Sélection de permissions invalide.");
  }
  return unique;
}

async function callTeamRpc(name: string, args: Record<string, unknown>) {
  await requireAdminTeamOwner();
  const supabase = await createSupabaseServerClient();
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    functionName: string,
    parameters: Record<string, unknown>,
  ) => Promise<{ error: { message: string } | null }>;
  const { error } = await rpc(name, args);
  if (error) {
    const message = error.message;
    if (message.includes("admin_account_not_eligible")) throw new Error("Ce compte possède déjà un rôle administratif et ne peut pas rejoindre cette équipe.");
    if (message.includes("permission_outside_admin_scope")) throw new Error("Une permission dépasse les droits de ton compte Admin.");
    if (message.includes("at_least_one_permission_required")) throw new Error("Attribue au moins une permission au collaborateur.");
    if (message.includes("invalid_target")) throw new Error("Ce collaborateur n’appartient pas à ton équipe.");
    throw new Error("Impossible d’enregistrer cette modification de l’équipe.");
  }
  revalidatePath("/admin/mon-equipe");
  revalidatePath("/admin");
}

export async function addAdminTeamMemberAction(formData: FormData) {
  const userId = String(formData.get("userId") ?? "").trim();
  if (!UUID_RE.test(userId)) throw new Error("Compte Revant invalide.");
  const permissionKeys = readPermissionKeys(formData);
  await callTeamRpc("admin_team_add_member", { p_user_id: userId, p_permission_keys: permissionKeys });
}

export async function updateAdminTeamMemberPermissionsAction(formData: FormData) {
  const memberId = String(formData.get("memberId") ?? "").trim();
  if (!UUID_RE.test(memberId)) throw new Error("Membre invalide.");
  const permissionKeys = readPermissionKeys(formData);
  await callTeamRpc("admin_team_update_member_permissions", { p_member_id: memberId, p_permission_keys: permissionKeys });
}

export async function setAdminTeamMemberStatusAction(formData: FormData) {
  const memberId = String(formData.get("memberId") ?? "").trim();
  const status = String(formData.get("status") ?? "");
  if (!UUID_RE.test(memberId) || !["active", "suspended"].includes(status)) throw new Error("Modification du statut invalide.");
  await callTeamRpc("admin_team_set_member_status", { p_member_id: memberId, p_status: status });
}

export async function removeAdminTeamMemberAction(formData: FormData) {
  const memberId = String(formData.get("memberId") ?? "").trim();
  if (!UUID_RE.test(memberId)) throw new Error("Membre invalide.");
  await callTeamRpc("admin_team_remove_member", { p_member_id: memberId });
}
