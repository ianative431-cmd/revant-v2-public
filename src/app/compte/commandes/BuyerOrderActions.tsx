"use client";

import { useActionState } from "react";
import { cancelBuyerOrder, type OrderActionState } from "@/server/orders/actions";

const initialState: OrderActionState = { error: null };

export default function BuyerOrderActions({ orderId }: { orderId: string }) {
  const [state, formAction, pending] = useActionState(cancelBuyerOrder, initialState);
  return (
    <form action={formAction} onSubmit={(event) => {
      if (!confirm("Annuler cette commande ? Cette action est possible uniquement avant confirmation du vendeur.")) event.preventDefault();
    }}>
      <input type="hidden" name="orderId" value={orderId} />
      <button type="submit" aria-busy={pending} disabled={pending} className="min-h-11 rounded-full border border-red-600 px-4 py-2.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50">
        {pending ? "..." : "Annuler la commande"}
      </button>
      {state.error && <p role="alert" aria-live="assertive" className="mt-1 text-[10px] text-red-600">{state.error}</p>}
      {state.success && <p role="status" aria-live="polite" className="mt-1 text-[10px] text-green-700">Commande annulée.</p>}
    </form>
  );
}
