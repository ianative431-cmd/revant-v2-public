"use client";

import { useState } from "react";

type CartItem = {
  id: string;
  name: string;
  price: number;
  currency: string;
  image: string | null;
  shopId?: string;
  shopName?: string | null;
  variantLabel?: string | null;
  quantity?: number;
};

export default function AddToCartButton({
  item,
  compact = false,
  iconOnly = false,
  disabled = false,
}: {
  item: CartItem;
  compact?: boolean;
  iconOnly?: boolean;
  disabled?: boolean;
}) {
  const [added, setAdded] = useState(false);

  function add() {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem("revant-cart") || "[]");
      const existing: CartItem[] = Array.isArray(parsed) ? parsed.filter((candidate): candidate is CartItem =>
        Boolean(candidate) && typeof candidate === "object" &&
        typeof candidate.id === "string" && typeof candidate.name === "string" &&
        typeof candidate.price === "number" && typeof candidate.currency === "string"
      ) : [];
      const normalizedVariant = item.variantLabel?.trim() || null;
      const index = existing.findIndex((candidate) => {
        const candidateVariant = typeof candidate.variantLabel === "string" ? candidate.variantLabel.trim() || null : null;
        return candidate.id === item.id && candidateVariant === normalizedVariant;
      });
      if (index >= 0) {
        existing[index] = { ...existing[index], ...item, variantLabel: normalizedVariant, quantity: Math.min(99, Math.max(1, Number(existing[index].quantity) || 1) + Math.max(1, Number(item.quantity) || 1)) };
      } else {
        existing.push({ ...item, variantLabel: normalizedVariant, quantity: Math.min(99, Math.max(1, Number(item.quantity) || 1)) });
      }
      localStorage.setItem("revant-cart", JSON.stringify(existing));
      window.dispatchEvent(new Event("revant-cart-updated"));
      setAdded(true);
      window.setTimeout(() => setAdded(false), 1800);
    } catch {
      setAdded(false);
    }
  }

  const baseClass = "revant-cart-action inline-flex shrink-0 items-center justify-center rounded-full border border-[var(--brand-border)] bg-[var(--brand-surface)] font-bold text-[var(--brand-text)] transition hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] disabled:cursor-not-allowed";
  const sizeClass = iconOnly
    ? "h-10 w-10"
    : compact
      ? "min-h-10 w-full px-3 py-2.5 text-[10px]"
      : "mt-3 w-full px-6 py-4 text-sm";

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={add}
      aria-label={added ? "Produit ajouté au panier" : "Ajouter au panier"}
      title={added ? "Ajouté au panier" : "Ajouter au panier"}
      aria-live="polite"
      className={`${baseClass} ${sizeClass} ${added ? "revant-cart-added border-green-600 text-green-600" : ""}`}
    >
      {iconOnly ? (
        added ? (
          <span aria-hidden="true" className="text-base leading-none">✓</span>
        ) : (
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 3h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.4L22 8H6" />
            <circle cx="10" cy="20" r="1" />
            <circle cx="18" cy="20" r="1" />
          </svg>
        )
      ) : added ? "AJOUTÉ AU PANIER ✓" : "AJOUTER AU PANIER"}
    </button>
  );
}
