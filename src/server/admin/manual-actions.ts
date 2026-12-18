"use server";
import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireSuperAdmin } from "@/server/auth/roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { adminDigest, manualIdentity, validAdminKey } from "@/server/auth/manual-admin.mjs";
import { checkRateLimit } from "@/server/security/rate-limit";

export async function manageManualAdmin(_: string, form: FormData): Promise<string> {
  const owner = await requireSuperAdmin();
  const operation = String(form.get("operation"));
  const identity = manualIdentity(form);
  const key = form.get("accessKey");
  let id = String(form.get("target"));
  if (!["create", "rotate", "revoke"].includes(operation)) return "Opération inconnue.";
  if (operation === "create" && !identity)
    return "Vérifie le nom, le prénom et la clé. Les deux noms doivent totaliser 57 caractères maximum.";
  if (operation !== "create" && (!/^[a-f0-9-]{36}$/i.test(id) || id === owner.id)) return "Compte invalide.";
  if (operation !== "revoke" && !validAdminKey(key)) return "Choisis une clé de 24 à 128 caractères.";
  if (!(await checkRateLimit("manual-admin:" + owner.id, 30, 600)))
    return "Trop de demandes. Réessaie dans quelques minutes.";
  const db = createSupabaseAdminClient();
  const salt = randomBytes(24).toString("hex");
  const digest = operation === "revoke" ? null : await adminDigest(key, salt);
  if (operation === "create" && identity) {
    const { data, error } = await db.auth.admin.createUser({
      email: randomUUID() + "@admin.revant.invalid",
      email_confirm: true,
      password: randomBytes(40).toString("base64url") + "!aA1",
      app_metadata: { revant_manual_admin: true },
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
  ) => Promise<{ error: { code: string } | null }>;
  const { error } = await rpc("manage_manual_administrator", {
    p_actor: owner.id,
    p_target: id,
    p_operation: operation,
    p_label: identity?.label ?? null,
    p_login: identity?.login ?? null,
    p_salt: salt,
    p_digest: digest,
  });
  if (error) {
    // Only clean up our fresh Auth record after an explicit transaction rejection.
    if (operation === "create" && /^[0-9A-Z]{5}$/.test(error.code)) await db.auth.admin.deleteUser(id);
    return error.code === "23505"
      ? "Ce nom et ce prénom sont déjà utilisés."
      : "Modification non confirmée. Actualise la liste avant de réessayer.";
  }
  revalidatePath("/admin/equipe");
  return operation === "revoke"
    ? "Accès révoqué."
    : operation === "rotate"
      ? "Nouvelle clé enregistrée. Les anciennes sessions sont fermées."
      : "Administrateur enregistré.";
}
