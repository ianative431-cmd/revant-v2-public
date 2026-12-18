"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestDeliveryForOrder, type DeliveryActionState } from "@/server/delivery/actions";

const initialState: DeliveryActionState = { error: null };

export default function RequestDeliveryButton({ orderId }: { orderId: string }) {
  const [state, formAction, pending] = useActionState(requestDeliveryForOrder, initialState);
  return (
    <form action={formAction}>
      <input type="hidden" name="orderId" value={orderId} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-full bg-brand-accent px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
      >
        {pending ? "Recherche…" : "Demander un livreur"}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-sm text-brand-text">
          {state.error}{" "}
          {state.error.includes("Aucun livreur") && (
            <Link className="underline" href="/compte/support">
              Contacter l’assistance
            </Link>
          )}
        </p>
      )}
      {state.success && <p className="mt-2 text-xs text-green-700">Demande envoyée aux livreurs actifs.</p>}
    </form>
  );
}
