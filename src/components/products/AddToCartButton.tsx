"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import { useEffect, useRef, useState } from "react";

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
  limit?: number;
};

export default function AddToCartButton({
  item,
  compact = false,
  iconOnly = false,
  disabled = false,
  tone = "outline",
  size,
  label,
  addedLabel,
}: {
  item: CartItem;
  compact?: boolean;
  iconOnly?: boolean;
  disabled?: boolean;
  /** "solid" = bouton noir plein des maquettes de référence. */
  tone?: "outline" | "solid";
  /** "tile" = petit bouton de carte produit, "block" = grand bouton de fiche produit. */
  size?: "tile" | "block";
  label?: string;
  addedLabel?: string;
}) {
  const { t } = useRegion();
  const [added, setAdded] = useState(false);

  const resetTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  const [notice, setNotice] = useState("");
  function add() {
    setNotice("");
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem("revant-cart") || "[]");
      const existing: CartItem[] = Array.isArray(parsed)
        ? parsed.filter(
            (candidate): candidate is CartItem =>
              Boolean(candidate) &&
              typeof candidate === "object" &&
              typeof candidate.id === "string" &&
              typeof candidate.name === "string" &&
              typeof candidate.price === "number" &&
              typeof candidate.currency === "string",
          )
        : [];
      const normalizedVariant = item.variantLabel?.trim() || null;
      const index = existing.findIndex((candidate) => {
        const candidateVariant =
          typeof candidate.variantLabel === "string" ? candidate.variantLabel.trim() || null : null;
        return candidate.id === item.id && candidateVariant === normalizedVariant;
      });
      const limit = item.limit ?? 99;
      const previous = index >= 0 ? Math.max(1, Number(existing[index].quantity) || 1) : 0;
      if (previous + (item.quantity ?? 1) > limit) {
        setAdded(false);
        setNotice(t("Stock limité à ") + limit + t(". Déjà dans ton panier : ") + previous + ".");
        return;
      }
      if (index >= 0) {
        existing[index] = {
          ...existing[index],
          ...item,
          variantLabel: normalizedVariant,
          quantity: Math.min(
            99,
            Math.max(1, Number(existing[index].quantity) || 1) + Math.max(1, Number(item.quantity) || 1),
          ),
        };
      } else {
        existing.push({
          ...item,
          variantLabel: normalizedVariant,
          quantity: Math.min(99, Math.max(1, Number(item.quantity) || 1)),
        });
      }
      localStorage.setItem("revant-cart", JSON.stringify(existing));
      window.dispatchEvent(new Event("revant-cart-updated"));
      setAdded(true);
      window.clearTimeout(resetTimer.current);
      resetTimer.current = window.setTimeout(() => setAdded(false), 1800);
    } catch {
      setNotice(t("Impossible de mettre à jour le panier."));
      setAdded(false);
    }
  }

  const solid = tone === "solid";
  const baseClass = solid
    ? "revant-cart-action inline-flex shrink-0 items-center justify-center bg-[var(--brand-text)] font-semibold text-[var(--brand-bg)] transition hover:opacity-90 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)] disabled:cursor-not-allowed disabled:opacity-40"
    : "revant-cart-action inline-flex shrink-0 items-center justify-center rounded-full border border-[var(--brand-border)] bg-[var(--brand-surface)] font-bold text-[var(--brand-text)] transition hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] disabled:cursor-not-allowed";
  const sizeClass =
    size === "tile"
      ? "h-8 rounded-lg px-3 text-[10px]"
      : size === "block"
        ? "h-14 w-full rounded-2xl text-sm"
        : iconOnly
          ? "h-10 w-10"
          : compact
            ? "min-h-10 w-full px-3 py-2.5 text-[10px]"
            : "mt-3 w-full px-6 py-4 text-sm";
  const addedClass = added
    ? solid
      ? "revant-cart-added !bg-green-600 !text-white"
      : "revant-cart-added border-green-600 text-green-600"
    : "";

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={add}
        aria-label={added ? t("Produit ajouté au panier") : t("Ajouter au panier")}
        title={added ? t("Ajouté au panier") : t("Ajouter au panier")}
        aria-live="polite"
        className={`${baseClass} ${sizeClass} ${addedClass}`}
      >
        {iconOnly ? (
          added ? (
            <span aria-hidden="true" className="text-base leading-none">
              ✓
            </span>
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="h-[18px] w-[18px]"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 3h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.4L22 8H6" />
              <circle cx="10" cy="20" r="1" />
              <circle cx="18" cy="20" r="1" />
            </svg>
          )
        ) : added ? (
          (addedLabel ?? t("AJOUTÉ AU PANIER ✓"))
        ) : (
          (label ?? t("AJOUTER AU PANIER"))
        )}
      </button>
      {notice && (
        <p role="status" className="py-2 text-sm text-brand-muted">
          {notice}
        </p>
      )}
    </>
  );
}
