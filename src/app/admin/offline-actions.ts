"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requirePermission, requireSuperAdmin } from "@/server/auth/roles";
import { hasAal2, isTrustedSuperAdminDevice } from "@/server/auth/super-admin";

type OfflineSuspensionRequest = { id: string; userId: string; suspended: boolean; expectedSuspended: boolean; reason: string };
type OfflineSuspensionResult = { id: string; status: "applied" | "already_applied" | "rejected"; message: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function syncOfflineSuspensionRequests(requests: OfflineSuspensionRequest[]): Promise<{ results: OfflineSuspensionResult[]; error: string | null }> {
  const actor = await requireSuperAdmin();
  await requirePermission("users.manage");
  const supabase = await createSupabaseServerClient();
  if (!(await hasAal2(supabase)) || !(await isTrustedSuperAdminDevice(actor.id))) {
    return { results: [], error: "Une session AAL2 sur un appareil approuvé est obligatoire pour synchroniser ces décisions." };
  }
  if (!Array.isArray(requests) || requests.length < 1 || requests.length > 50) {
    return { results: [], error: "Lot de synchronisation invalide." };
  }
  const admin = createSupabaseAdminClient();
  const results: OfflineSuspensionResult[] = [];
  const seen = new Set<string>();
  for (const request of requests) {
    if (!request || !UUID.test(request.id) || !UUID.test(request.userId) || typeof request.suspended !== "boolean" || typeof request.expectedSuspended !== "boolean" || seen.has(request.id)) {
      if (request && typeof request.id === "string") results.push({ id: request.id, status: "rejected", message: "Demande locale invalide ou dupliquée." });
      continue;
    }
    seen.add(request.id);
    const reason = typeof request.reason === "string" ? request.reason.trim().slice(0, 300) : "";
    if (reason.length < 5) {
      results.push({ id: request.id, status: "rejected", message: "Le motif doit contenir au moins cinq caractères." });
      continue;
    }
    const { data: profile, error: profileError } = await admin.from("profiles").select("id,is_suspended").eq("id", request.userId).maybeSingle();
    if (profileError || !profile) {
      results.push({ id: request.id, status: "rejected", message: "Compte introuvable ou statut impossible à vérifier." });
      continue;
    }
    if (profile.is_suspended === request.suspended) {
      results.push({ id: request.id, status: "already_applied", message: "Le statut demandé est déjà actif sur le serveur." });
      continue;
    }
    if (profile.is_suspended !== request.expectedSuspended) {
      results.push({ id: request.id, status: "rejected", message: "Conflit : le statut du compte a changé depuis la création de cette demande. Recharge la fiche avant de décider." });
      continue;
    }
    const { error } = await supabase.rpc("admin_set_user_suspension", {
      p_user_id: request.userId,
      p_suspended: request.suspended,
      p_reason: reason,
    });
    if (error) {
      results.push({ id: request.id, status: "rejected", message: "Le serveur a refusé la décision. Recharge les données et vérifie les permissions." });
      continue;
    }
    results.push({ id: request.id, status: "applied", message: request.suspended ? "Compte suspendu sur le serveur." : "Compte réactivé sur le serveur." });
  }
  if (results.some((result) => result.status !== "rejected")) {
    revalidatePath("/admin/utilisateur-vendeur");
    revalidatePath("/admin/utilisateurs");
    revalidatePath("/admin/vendeurs");
    revalidatePath("/admin");
  }
  return { results, error: null };
}
