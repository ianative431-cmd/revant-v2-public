"use server";
import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireSuperAdmin, requireAdminTeamOwner, getCurrentUserPermissions } from "@/server/auth/roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { adminDigest, manualIdentity, validAdminKey } from "@/server/auth/manual-admin.mjs";
import { checkRateLimit } from "@/server/security/rate-limit";
import { DELEGABLE, profileKeys } from "@/content/admin/workspace";

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
async function save(actor: string, form: FormData, owner?: string) {
  const operation = String(form.get("operation"));
  const member = owner !== undefined;
  const roles = [...new Set(form.getAll("workspaceRoles").map(String))];
  const keys = member ? [...new Set(form.getAll("permissions").map(String))] : profileKeys(roles);
  const identity = manualIdentity(form);
  const key = form.get("accessKey");
  let id = String(form.get("target"));
  if (
    !(
      member ? ["create", "update", "rotate", "suspend", "remove"] : ["create", "rotate", "revoke", "roles"]
    ).includes(operation)
  )
    return "Opération inconnue.";
  if (["create", "rotate"].includes(operation) && !validAdminKey(key))
    return "Saisis une clé d’accès sur une seule ligne.";
  if (operation === "create" && !identity)
    return "Vérifie le nom et le prénom. Les deux noms doivent totaliser 57 caractères maximum.";
  if (operation !== "create" && (!uuid.test(id) || id === actor)) return "Compte invalide.";
  if (["create", "update", "roles"].includes(operation) && !keys.length)
    return "Sélectionne au moins un rôle ou une permission.";
  if (member) {
    if (!uuid.test(owner) || keys.some((k) => !DELEGABLE.some(([id]) => k === id)))
      return "Sélection non autorisée.";
    if (actor === owner) {
      const granted = await getCurrentUserPermissions();
      if (keys.some((k) => !granted.includes(k))) return "Ces droits dépassent ton accès.";
    }
  }
  if (!(await checkRateLimit("manual-admin:" + actor, 30, 600)))
    return "Trop de demandes. Réessaie dans quelques minutes.";
  const db = createSupabaseAdminClient();
  const salt = randomBytes(24).toString("hex");
  const digest = operation === "create" || operation === "rotate" ? await adminDigest(key, salt) : null;
  if (operation === "create" && identity) {
    const { data, error } = await db.auth.admin.createUser({
      email: randomUUID() + "@admin.revant.invalid",
      email_confirm: true,
      password: randomBytes(40).toString("base64url") + "!aA1",
      app_metadata: member ? { revant_manual_member: true } : { revant_manual_admin: true },
      user_metadata: {
        first_name: identity.first,
        last_name: identity.last,
        display_name: identity.last + " " + identity.first,
      },
    });
    if (error || !data.user) return "Création du compte impossible. Réessaie.";
    id = data.user.id;
  }
  const rpc = db.rpc.bind(db) as unknown as (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<{ error: { code: string; message: string } | null }>;
  const { error } = await rpc(member ? "manage_workspace_member" : "configure_admin_workspace", {
    p_actor: actor,
    p_target: id,
    p_operation: operation,
    p_label: identity?.label ?? null,
    p_login: identity?.login ?? null,
    p_salt: salt,
    p_digest: digest,
    p_keys: keys,
    ...(member ? { p_owner: owner } : { p_roles: roles }),
  });
  if (error) {
    if (operation === "create" && /^[0-9A-Z]{5}$/.test(error.code)) await db.auth.admin.deleteUser(id);
    return error.code === "23505"
      ? "Ce nom et ce prénom sont déjà utilisés."
      : error.message === "invalid_scope"
        ? "Sélectionne des droits autorisés par le responsable."
        : "Modification non confirmée. Actualise la liste avant de réessayer.";
  }
  revalidatePath("/admin/equipe");
  revalidatePath("/admin/mon-equipe");
  const message = operation === "rotate"
    ? "Nouvelle clé enregistrée. Les anciennes sessions sont fermées."
    : operation === "revoke"
      ? "Accès révoqué."
      : operation === "suspend"
        ? "Accès suspendu."
        : operation === "remove"
          ? "Membre retiré."
          : operation === "roles"
            ? "Rôles mis à jour. Reconnexion nécessaire."
            : member
              ? "Membre enregistré."
              : "Administrateur enregistré.";
  return { message, operation };
}
export async function manageManualAdmin(_: string, form: FormData) {
  const user = await requireSuperAdmin();
  return save(user.id, form);
}
export async function manageOwnMember(_: string, form: FormData) {
  const user = await requireAdminTeamOwner();
  return save(user.id, form, user.id);
}
export async function manageSupervisedMember(_: string, form: FormData) {
  const user = await requireSuperAdmin();
  return save(user.id, form, String(form.get("owner")));
}
