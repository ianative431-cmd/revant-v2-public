"use client";

import { useActionState } from "react";
import { LoaderCircle, RefreshCw, Smartphone } from "lucide-react";
import { submitTrial } from "@/server/services/payments/actions";

type Props = {
  hosted: boolean;
  orderId: string;
  requestId: string;
  amount: number;
  fee: number;
  refresh: boolean;
};

export default function TrialForm({ hosted, orderId, requestId, amount, fee, refresh }: Props) {
  const [error, submit, busy] = useActionState(
    submitTrial.bind(null, orderId, requestId, amount, fee, hosted),
    "",
  );
  const Icon = busy ? LoaderCircle : refresh ? RefreshCw : Smartphone;
  return (
    <form action={submit} className="mt-4 grid gap-3" aria-busy={busy}>
      {refresh ? (
        <input type="hidden" name="scenario" value="refresh" />
      ) : (
        <label className="grid gap-2 text-xs font-semibold">
          {hosted ? "Scénario GeniusPay" : "Scénario Mobile Money"}
          <select
            name="scenario"
            disabled={busy}
            className="min-h-12 w-full min-w-0 rounded-xl border border-brand-border bg-brand-bg px-3 text-base text-brand-text"
          >
            <option value="success">Paiement accepté</option>
            <option value="delayed">{hosted ? "En attente" : "Confirmation différée"}</option>
            <option value="declined">Paiement refusé</option>
            {!hosted && <option value="insufficient">Solde insuffisant</option>}
          </select>
        </label>
      )}
      <button
        disabled={busy}
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand-accent px-4 py-3 text-sm font-bold text-[var(--brand-accent-contrast)] disabled:opacity-60"
      >
        <Icon className={busy ? "motion-safe:animate-spin" : ""} size={17} aria-hidden />
        {busy
          ? "Vérification en cours…"
          : refresh
            ? "Vérifier le statut"
            : hosted
              ? "Ouvrir l’essai GeniusPay"
              : "Lancer l’essai"}
      </button>
      {error && (
        <p className="text-sm" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
