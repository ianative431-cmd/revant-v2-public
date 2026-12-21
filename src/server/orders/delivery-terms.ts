"use server";
import { revalidatePath } from "next/cache";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { checkRateLimit } from "@/server/security/rate-limit";
import { isId } from "@/server/services/payments/sandbox.mjs";
import { studioDb } from "@/server/studio/db";
export async function saveTerms(previous: string, form: FormData) {
  const user = await requireUserWithLegalConsent();
  const order = String(form.get("orderId")),
    revision = String(form.get("revision") || "") || null;
  const op = String(form.get("operation")),
    fee = String(form.get("fee") ?? "").trim();
  if (!isId(order) || (revision && !isId(revision)) || !["offer", "accept", "decline"].includes(op))
    return "Demande invalide.";
  if (op === "offer" && (!/^\d{1,8}$/.test(fee) || Number(fee) > 10000000))
    return "Indique les frais en francs entiers.";
  if (!(await checkRateLimit("delivery_terms:" + user.id, 20, 300))) return "Réessaie dans quelques minutes.";
  const { data, error } = await studioDb().rpc("respond_delivery_terms", {
    p_order: order,
    p_actor: user.id,
    p_action: op,
    p_revision: revision,
    p_fee: op === "offer" ? Number(fee) : null,
  });
  revalidatePath("/compte/commandes/" + order);
  revalidatePath("/compte/boutique/commandes");
  revalidatePath("/wallet");
  if (error) return "Enregistrement indisponible. Vérifie ta connexion.";
  if (!data) return "Cette commande a changé ou ne permet plus cette action. Actualise la page.";
  return "";
}
