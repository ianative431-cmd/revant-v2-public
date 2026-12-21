"use client";
import { useActionState } from "react";
import { Truck } from "lucide-react";
import { saveTerms } from "@/server/orders/delivery-terms";
type Props = {
  seller?: boolean;
  orderId: string;
  subtotal: number;
  terms?: { state: string; fee: number; revision: string };
};
export default function DeliveryTerms({ seller, orderId, subtotal, terms }: Props) {
  const [error, action, pending] = useActionState(saveTerms, "");
  const offered = terms?.state === "proposed",
    accepted = terms?.state === "accepted";
  if (!seller && !terms) return null;
  const button =
    "rounded-full bg-brand-accent px-4 py-3 font-bold text-[var(--brand-accent-contrast)] disabled:opacity-60";
  return (
    <section className="mt-4 rounded-2xl border border-brand-border bg-brand-bg p-4 text-sm">
      <h3 className="flex items-center gap-2 font-bold">
        <Truck size={18} aria-hidden />
        Paiement à la livraison
      </h3>
      {terms && terms.state !== "declined" && (
        <div className="my-3 grid gap-1">
          <div className="flex flex-wrap justify-between gap-2">
            <span>Livraison</span>
            <b>{terms.fee === 0 ? "Gratuite" : terms.fee.toLocaleString("fr-FR") + " FCFA"}</b>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <span>{accepted ? "Total accepté" : "Total proposé"}</span>
            <b>{(subtotal + terms.fee).toLocaleString("fr-FR")} FCFA</b>
          </div>
        </div>
      )}
      <p role="status" className="mt-2 text-xs leading-relaxed text-brand-muted">
        {accepted
          ? "Montant accepté. Le règlement se fait à la remise du colis. Aucun débit en ligne."
          : offered
            ? seller
              ? "En attente de l’accord du client."
              : "Vérifie le total avant de t’engager à régler à la remise du colis."
            : seller
              ? terms
                ? "Le client souhaite une autre proposition."
                : "Indique 0 pour une livraison gratuite."
              : "La boutique peut proposer un nouveau tarif."}
      </p>
      {!accepted && (seller ? !offered : offered) && (
        <form action={action} className="mt-3 flex flex-wrap items-end gap-2 text-xs">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="revision" value={terms?.revision ?? ""} />
          {seller ? (
            <>
              <label className="grid min-w-0 gap-1 font-semibold">
                Frais en FCFA
                <input
                  required
                  inputMode="numeric"
                  name="fee"
                  type="number"
                  min={0}
                  max={10000000}
                  step={1}
                  className="min-h-11 w-full min-w-0 rounded-xl border border-brand-border bg-brand-surface px-3 text-base"
                />
              </label>
              <button disabled={pending} className={button} name="operation" value="offer">
                Proposer les frais
              </button>
            </>
          ) : (
            <>
              <button className={button} name="operation" value="accept" disabled={pending}>
                Accepter le total
              </button>
              <button
                className="min-h-11 rounded-full border border-brand-border px-4 font-semibold"
                name="operation"
                value="decline"
                disabled={pending}
              >
                Demander un autre tarif
              </button>
            </>
          )}
          {error && (
            <p className="w-full" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
