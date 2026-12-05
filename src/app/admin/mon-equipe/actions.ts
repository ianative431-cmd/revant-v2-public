"use server";

import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminTeamOwner } from "@/server/auth/roles";
import { requireUserWithLegalConsent } from "@/server/legal/consent";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^[a-f0-9]{64}$/i;
const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const ALLOWED = new Set([
  "users.view", "users.manage", "products.view", "products.manage",
  "shops.view", "shops.manage", "catalog.manage", "support.manage",
  "marketing.manage",
]);

function normalizePermissionKeys(values: string[]): string[] {
  const unique = [...new Set(values)];
  if (unique.length === 0 || unique.some((value) => !ALLOWED.has(value))) {
    throw new Error("Sélection de permissions invalide.");
  }
  return unique;
}

async function rpcClient() {
  const supabase = await createSupabaseServerClient();
  return supabase.rpc.bind(supabase) as unknown as (
    functionName: string,
    parameters: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
}

async function callOwnerRpc(name: string, args: Record<string, unknown>) {
  await requireAdminTeamOwner();
  const rpc = await rpcClient();
  const { error } = await rpc(name, args);
  if (error) {
    const message = error.message;
    if (message.includes("permission_outside_admin_scope")) throw new Error("Une permission dépasse les droits de ton compte Admin.");
    if (message.includes("at_least_one_permission_required")) throw new Error("Attribue au moins une permission au collaborateur.");
    if (message.includes("invalid_target")) throw new Error("Cette invitation ou ce collaborateur n’appartient pas à ton équipe.");
    throw new Error("Impossible d’enregistrer cette modification de l’équipe.");
  }
  revalidatePath("/admin/mon-equipe");
  revalidatePath("/admin");
}

export async function createAdminTeamInviteAction(emailValue: string, permissionValues: string[]): Promise<{ error?: string; inviteUrl?: string }> {
  await requireAdminTeamOwner();
  const email = String(emailValue ?? "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) return { error: "Adresse e-mail invalide." };
  let permissionKeys: string[];
  try {
    permissionKeys = normalizePermissionKeys(Array.isArray(permissionValues) ? permissionValues.map(String) : []);
  } catch {
    return { error: "Sélectionne au moins une permission autorisée." };
  }

  const requestHeaders = await headers();
  const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const requestOrigin = requestHeaders.get("origin");
  const originValue = (configuredOrigin || requestOrigin || "").replace(/\/+$/, "");
  if (!originValue) return { error: "Impossible de déterminer l’adresse publique de Revant." };
  let origin: string;
  try {
    const parsed = new URL(originValue);
    if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") return { error: "L’invitation doit utiliser une adresse HTTPS." };
    origin = parsed.origin;
  } catch {
    return { error: "Adresse publique de Revant invalide." };
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const rpc = await rpcClient();
  const { error } = await rpc("admin_team_create_invite", {
    p_email: email,
    p_permission_keys: permissionKeys,
    p_token_hash: tokenHash,
  });
  if (error) {
    if (error.message.includes("permission_outside_admin_scope")) return { error: "Une permission dépasse les droits de ton compte Admin." };
    if (error.message.includes("invalid_email")) return { error: "Adresse e-mail invalide." };
    return { error: "Impossible de créer cette invitation. Vérifie les permissions et réessaie." };
  }

  revalidatePath("/admin/mon-equipe");
  return { inviteUrl: new URL("/admin-invitation?token=" + token, origin).toString() };
}

export async function revokeAdminTeamInviteAction(formData: FormData) {
  const inviteId = String(formData.get("inviteId") ?? "").trim();
  if (!UUID_RE.test(inviteId)) throw new Error("Invitation invalide.");
  await callOwnerRpc("admin_team_revoke_invite", { p_invite_id: inviteId });
}

export async function updateAdminTeamMemberPermissionsAction(formData: FormData) {
  const memberId = String(formData.get("memberId") ?? "").trim();
  if (!UUID_RE.test(memberId)) throw new Error("Membre invalide.");
  const permissionKeys = normalizePermissionKeys(formData.getAll("permissionKeys").map((value) => String(value)));
  await callOwnerRpc("admin_team_update_member_permissions", { p_member_id: memberId, p_permission_keys: permissionKeys });
}

export async function setAdminTeamMemberStatusAction(formData: FormData) {
  const memberId = String(formData.get("memberId") ?? "").trim();
  const status = String(formData.get("status") ?? "");
  if (!UUID_RE.test(memberId) || !["active", "suspended"].includes(status)) throw new Error("Modification du statut invalide.");
  await callOwnerRpc("admin_team_set_member_status", { p_member_id: memberId, p_status: status });
}

export async function removeAdminTeamMemberAction(formData: FormData) {
  const memberId = String(formData.get("memberId") ?? "").trim();
  if (!UUID_RE.test(memberId)) throw new Error("Membre invalide.");
  await callOwnerRpc("admin_team_remove_member", { p_member_id: memberId });
}

export async function acceptAdminTeamInviteAction(tokenValue: string): Promise<{ error?: string; success?: true }> {
  const token = String(tokenValue ?? "").trim();
  if (!TOKEN_RE.test(token)) return { error: "Lien d’invitation invalide ou expiré." };
  await requireUserWithLegalConsent();
  const tokenHash = createHash("sha256").update(token.toLowerCase()).digest("hex");
  const rpc = await rpcClient();
  const { error } = await rpc("admin_team_accept_invite", { p_token_hash: tokenHash });
  if (error) {
    const message = error.message;
    if (message.includes("email_not_verified")) return { error: "Vérifie d’abord l’adresse e-mail de ton compte Revant." };
    if (message.includes("invite_email_mismatch")) return { error: "Connecte-toi avec l’adresse e-mail qui a reçu cette invitation." };
    if (message.includes("admin_account_not_eligible")) return { error: "Un compte qui possède déjà un rôle administratif ne peut pas rejoindre cette équipe." };
    if (message.includes("invite_invalid_or_expired")) return { error: "Cette invitation est invalide, expirée ou déjà utilisée." };
    if (message.includes("team_owner_not_active")) return { error: "L’accès de l’administrateur qui t’a invité n’est plus actif." };
    return { error: "Impossible d’accepter cette invitation." };
  }
  revalidatePath("/admin");
  return { success: true as const };
}
