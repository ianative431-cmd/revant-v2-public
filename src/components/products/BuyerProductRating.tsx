"use client";

import { useState } from "react";

type BuyerProductRatingProps = {
  orderId: string;
  productId: string;
  productName: string;
  initialReview: { rating: number; isPublished: boolean } | null;
};

export default function BuyerProductRating({
  orderId,
  productId,
  productName,
  initialReview,
}: BuyerProductRatingProps) {
  const [rating, setRating] = useState(initialReview?.rating ?? 0);
  const [submitted, setSubmitted] = useState(Boolean(initialReview));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(
    initialReview
      ? initialReview.isPublished
        ? "Merci, ton avis est publié."
        : "Ta note a été reçue et attend sa validation."
      : "",
  );

  async function submitRating() {
    if (rating < 1 || rating > 5 || saving || submitted) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(productId)}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ orderId, rating }),
      });
      const result = await response.json().catch(() => null) as { error?: string; message?: string } | null;
      if (!response.ok) {
        if (response.status === 409) {
          setSubmitted(true);
          setMessage("Une note existe déjà pour cet article et cette commande.");
          return;
        }
        throw new Error(result?.error || "La note n’a pas pu être envoyée.");
      }
      setSubmitted(true);
      setMessage(result?.message || "Merci. Ta note a été envoyée pour vérification.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Une erreur est survenue. Réessaie.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-bg)] p-3" aria-label={`Noter ${productName}`}>
      <p className="text-xs font-bold">{submitted ? "Ta note" : "Note cet article"}</p>
      <div className="mt-1 flex items-center gap-1" role="group" aria-label={`Note de ${productName} sur 5 étoiles`}>
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            disabled={submitted || saving}
            onClick={() => setRating(value)}
            aria-label={`${value} étoile${value > 1 ? "s" : ""}`}
            aria-pressed={rating === value}
            className="grid h-9 w-9 place-items-center rounded-lg text-[25px] leading-none text-amber-500 transition-transform duration-150 hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-accent)] disabled:cursor-default"
          >
            {value <= rating ? "★" : "☆"}
          </button>
        ))}
      </div>
      {!submitted && (
        <button
          type="button"
          onClick={() => void submitRating()}
          disabled={rating === 0 || saving}
          className="mt-2 min-h-10 rounded-full bg-brand-accent px-4 py-2 text-xs font-bold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving ? "Envoi…" : "Envoyer ma note"}
        </button>
      )}
      {message && <p role="status" aria-live="polite" className="mt-2 text-[11px] leading-relaxed text-[var(--brand-muted)]">{message}</p>}
    </div>
  );
}
