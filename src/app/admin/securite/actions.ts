"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasPermission, requireSuperAdmin } from "@/server/auth/roles";
import { checkRateLimit } from "@/server/security/rate-limit";

export type SessionState = { error?: string; message?: string };

export async function endTeamSessions(_: SessionState, form: FormData): Promise<SessionState> {
  const actor = await requireSuperAdmin();
  const id = String(form.get("identityId") ?? "");
  if (!(await hasPermission("audit.view")) || form.get("confirm") !== "yes" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return { error: "Demande de déconnexion invalide." };
  }
  if (!(await checkRateLimit("session-revoke:" + actor.id, 12, 300))) {
    return { error: "Trop de demandes. Réessaie dans quelques minutes." };
  }
  const db = createSupabaseAdminClient();
  const access = db as unknown as SupabaseClient;
  const { data: identity, error } = await access.from("admin_access_identities")
    .select("user_id").eq("id", id).eq("active", true).maybeSingle();
  if (error || !identity?.user_id || identity.user_id === actor.id) return { error: "Compte indisponible." };
  const { data: owners, error: roleError } = await db.from("user_roles")
    .select("role").eq("user_id", identity.user_id).eq("role", "super_admin").limit(1);
  if (roleError || !owners || owners.length) return { error: "Compte protégé ou vérification impossible." };

  const { error: auditError } = await db.from("admin_actions").insert({
    admin_id: actor.id, target_type: "admin_access_sessions", target_id: identity.user_id,
    action: "update", reason: "Demande de fermeture des sessions d’équipe", metadata: {},
  });
  if (auditError) return { error: "Journal indisponible. Aucune session fermée." };
  const now = new Date().toISOString();
  const { error: updateError, count } = await access.from("admin_access_sessions")
    .update({ revoked_at: now }, { count: "exact" })
    .eq("identity_id", id).eq("user_id", identity.user_id)
    .is("revoked_at", null).gt("expires_at", now);
  if (updateError) return { error: "Fermeture non confirmée. Actualise la page." };
  revalidatePath("/admin/securite");
  revalidatePath("/admin/equipe");
  return { message: count === 0 ? "Les sessions étaient déjà fermées." : "Sessions fermées. La clé reste valide." };
}
