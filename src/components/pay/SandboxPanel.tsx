import { randomUUID } from "node:crypto";
import { FlaskConical } from "lucide-react";
import type { Order } from "@/types/order";
import { canTryOrder, sandboxConfig } from "@/server/services/payments/sandbox.mjs";
import { buyerTrial, type TrialStatus } from "@/server/services/payments/trials";
import TrialForm from "./TrialForm";

const states: Record<TrialStatus, string> = {
  pending: "En attente du prestataire. Vérifie à nouveau dans quelques instants.",
  paid: "Paiement d’essai confirmé par le prestataire.",
  failed: "Essai échoué. Tu peux choisir un autre scénario.",
  cancelled: "Essai annulé.",
  refunded: "Remboursement d’essai confirmé par le prestataire.",
};

export default async function SandboxPanel({
  order,
  buyerId,
  disputed,
}: {
  order: Order;
  buyerId: string;
  disputed: boolean;
}) {
  const sandbox = sandboxConfig();
  if (!sandbox?.buyers.has(buyerId) || order.buyer_id !== buyerId) return null;
  const provider = sandbox.config.provider;
  const trial = await buyerTrial(order.id, buyerId, provider).catch(() => undefined);
  const eligible = !disputed && canTryOrder(order);
  const retry = trial !== undefined && (!trial || trial.status === "failed" || trial.status === "cancelled");
  const refresh = trial?.status === "pending";
  return (
    <section id="essai" className="mt-5 rounded-3xl border border-brand-border bg-brand-surface p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-base font-bold">
        <FlaskConical size={19} />
        Revant Pay · Essai
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-brand-muted">
        Environnement de test {provider === "geniuspay" ? "GeniusPay" : "iMoney"}. Aucun débit, aucun
        versement et aucun changement du statut de la commande.
      </p>
      <div role="status" className="mt-4 rounded-2xl bg-brand-bg p-4 text-sm">
        {trial && (
          <p className="mb-1 font-bold">Dernier essai · {trial.amount.toLocaleString("fr-FR")} XOF</p>
        )}
        {trial === undefined
          ? "Service de test indisponible."
          : trial
            ? states[trial.status]
            : eligible
              ? "Montant de l’essai · " + order.total_amount.toLocaleString("fr-FR") + " XOF"
              : "Essai réservé aux commandes confirmées sans litige avec frais validés, à partir de 50 XOF."}
      </div>
      {(refresh || (retry && eligible)) && (
        <TrialForm
          hosted={provider === "geniuspay"}
          key={trial?.id ?? "new"}
          orderId={order.id}
          requestId={randomUUID()}
          amount={order.total_amount}
          fee={order.delivery_fee}
          refresh={refresh}
        />
      )}
    </section>
  );
}
