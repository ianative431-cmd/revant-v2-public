"use server";

import { redirect } from "next/navigation";
import { confirmGeniusAccount } from "@/server/integrations/geniuspay-sandbox.mjs";
import { revalidatePath } from "next/cache";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { checkRateLimit } from "@/server/security/rate-limit";
import { buyerTrial, checkTrial, reserveTrial } from "./trials";
import { isId, isScenario, sandboxConfig } from "./sandbox.mjs";

export async function submitTrial(
  orderId: string,
  requestId: string,
  amount: number,
  fee: number,
  hosted: boolean,
  previous: string,
  form: FormData,
): Promise<string> {
  const user = await requireUserWithLegalConsent();
  const sandbox = sandboxConfig();
  if (!sandbox?.buyers.has(user.id) || !isId(orderId) || !isId(requestId)) return "Essai indisponible.";
  const { provider } = sandbox.config;
  if (hosted !== (provider === "geniuspay")) return "Le prestataire a changé. Actualise la commande.";
  const scenario = form.get("scenario");
  const refresh = scenario === "refresh";
  if (typeof scenario !== "string" || (!refresh && !isScenario(scenario))) return "Choisis un scénario.";
  if (provider === "geniuspay" && scenario === "insufficient") return "Scénario indisponible.";
  let checkout: string | undefined;
  try {
    if (!(await checkRateLimit("revant-pay:test:" + user.id, 12, 60)))
      return "Patiente une minute avant de réessayer.";
    if (!refresh && provider === "geniuspay") await confirmGeniusAccount({ config: sandbox.config });
    const row = refresh
      ? await buyerTrial(orderId, user.id, provider)
      : await reserveTrial(orderId, user.id, requestId, amount, fee, scenario, provider);
    if (row) checkout = await checkTrial(row, sandbox.config, !refresh);
    revalidatePath("/compte/commandes/" + orderId);
    if (!row) return "Cet essai a déjà été pris en compte. Actualise la commande.";
  } catch {
    revalidatePath("/compte/commandes/" + orderId);
    return "Impossible de confirmer l’essai. Vérifie le statut avant de réessayer.";
  }
  if (checkout) redirect(checkout);
  return "";
}
