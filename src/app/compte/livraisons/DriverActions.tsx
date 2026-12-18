"use client";

import { useActionState } from "react";
import {
  claimDelivery,
  confirmDeliveryCode,
  updateDeliveryStatus,
  type DeliveryActionState,
} from "@/server/delivery/actions";

const initialState: DeliveryActionState = { error: null };

export function ClaimDeliveryButton({ deliveryId }: { deliveryId: string }) {
  const [state, formAction, pending] = useActionState(claimDelivery, initialState);
  return (
    <form action={formAction}>
      <input type="hidden" name="deliveryId" value={deliveryId} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-full bg-[var(--brand-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--brand-accent-contrast)] transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] disabled:opacity-50"
      >
        {pending ? "Attribution…" : "Prendre cette livraison"}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-xs text-brand-text">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function DeliveryStepButton({
  deliveryId,
  status,
}: {
  deliveryId: string;
  status: "picked_up" | "in_transit";
}) {
  const [state, formAction, pending] = useActionState(updateDeliveryStatus, initialState);
  const label = status === "picked_up" ? "Confirmer la récupération" : "Démarrer le trajet";
  return (
    <form action={formAction}>
      <input type="hidden" name="deliveryId" value={deliveryId} />
      <input type="hidden" name="status" value={status} />
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="min-h-11 rounded-full border border-[var(--brand-border)] bg-[var(--brand-surface)] px-3 py-2.5 text-xs font-semibold text-[var(--brand-text)] transition hover:border-[var(--brand-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] disabled:opacity-50"
      >
        {pending ? "Mise à jour…" : label}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-xs text-brand-text">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function DeliveryIncidentForm({ deliveryId }: { deliveryId: string }) {
  const [state, formAction, pending] = useActionState(updateDeliveryStatus, initialState);
  return (
    <details className="mt-3 rounded-xl border border-brand-border bg-brand-bg p-3">
      <summary className="min-h-11 py-3 cursor-pointer text-xs font-semibold text-brand-text">
        Signaler un incident
      </summary>
      <form action={formAction} className="mt-3 space-y-3">
        <input type="hidden" name="deliveryId" value={deliveryId} />
        <input type="hidden" name="status" value="failed" />
        <div>
          <label
            htmlFor={`incident-category-${deliveryId}`}
            className="mb-1 block text-xs font-semibold text-brand-text"
          >
            Nature de l’incident
          </label>
          <select
            id={`incident-category-${deliveryId}`}
            name="incidentCategory"
            required
            className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-text"
          >
            <option value="">Choisir un motif</option>
            <option value="recipient_unavailable">Destinataire absent</option>
            <option value="address_issue">Adresse ou repère incorrect</option>
            <option value="package_issue">Problème concernant le colis</option>
            <option value="vehicle_issue">Panne ou problème de transport</option>
            <option value="safety_issue">Problème de sécurité</option>
            <option value="other">Autre incident</option>
          </select>
        </div>
        <div>
          <label
            htmlFor={`incident-details-${deliveryId}`}
            className="mb-1 block text-xs font-semibold text-brand-text"
          >
            Description factuelle
          </label>
          <textarea
            id={`incident-details-${deliveryId}`}
            name="incidentDetails"
            required
            minLength={5}
            maxLength={400}
            rows={3}
            className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-text"
            placeholder="Décris ce qui s’est passé, sans données inutiles."
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="rounded-full bg-red-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Enregistrement…" : "Enregistrer l’incident"}
        </button>
        {state.error && (
          <p role="alert" className="text-xs text-brand-text">
            {state.error}
          </p>
        )}
        {state.success && (
          <p role="status" aria-live="polite" className="text-xs font-semibold text-brand-text">
            Incident enregistré et boutique notifiée.
          </p>
        )}
      </form>
    </details>
  );
}

export function DeliveryCodeForm({ deliveryId }: { deliveryId: string }) {
  const [state, formAction, pending] = useActionState(confirmDeliveryCode, initialState);
  return (
    <form
      action={formAction}
      className="mt-3 space-y-2 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)] p-3"
    >
      <input type="hidden" name="deliveryId" value={deliveryId} />
      <label
        htmlFor={`delivery-code-${deliveryId}`}
        className="block text-xs font-semibold text-[var(--brand-text)]"
      >
        Code donné par l’acheteur
      </label>
      <input
        id={`delivery-code-${deliveryId}`}
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{4}([0-9]{2})?"
        minLength={4}
        maxLength={6}
        required
        className="min-h-11 w-full rounded-lg border border-[var(--brand-border)] bg-[var(--brand-surface)] px-3 py-2 text-sm tracking-[0.25em] text-[var(--brand-text)] focus:border-[var(--brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/15"
        placeholder="4 ou 6 chiffres"
      />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-full bg-[var(--brand-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--brand-accent-contrast)] transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] disabled:opacity-50"
      >
        {pending ? "Vérification…" : "Confirmer la remise"}
      </button>
      <p className="text-[11px] leading-relaxed text-[var(--brand-muted)]">
        Ne confirme la remise qu’après avoir remis physiquement la commande à l’acheteur.
      </p>
      {state.error && (
        <p role="alert" className="text-xs text-brand-text">
          {state.error}
        </p>
      )}
    </form>
  );
}
