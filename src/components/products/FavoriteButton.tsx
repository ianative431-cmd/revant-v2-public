"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Heart } from "lucide-react";

const STORAGE_KEY = "revant-favorites";
const EVENT_NAME = "revant-favorites-updated";

function readFavorites(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT_NAME, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT_NAME, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Favoris stockés sur l'appareil (aucune donnée envoyée au serveur). */
export default function FavoriteButton({
  productId,
  variant = "round",
}: {
  productId: string;
  variant?: "round" | "square";
}) {
  const liked = useSyncExternalStore(
    subscribe,
    () => readFavorites().includes(productId),
    () => false,
  );

  const toggle = useCallback(() => {
    try {
      const current = readFavorites();
      const next = current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(-200)));
      window.dispatchEvent(new Event(EVENT_NAME));
    } catch {
      // Les favoris sont un confort : une erreur de stockage ne doit rien bloquer.
    }
  }, [productId]);

  const sizeClass =
    variant === "square"
      ? "h-14 w-14 rounded-2xl border border-[var(--brand-text)] bg-[var(--brand-surface)]"
      : "h-7 w-7 rounded-full bg-[var(--brand-surface)] shadow-sm";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={liked}
      aria-label={liked ? "Retirer des favoris" : "Ajouter aux favoris"}
      className={`inline-flex shrink-0 items-center justify-center text-[var(--brand-text)] transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)] ${sizeClass}`}
    >
      <Heart
        size={variant === "square" ? 22 : 14}
        strokeWidth={1.8}
        fill={liked ? "currentColor" : "none"}
        aria-hidden="true"
      />
    </button>
  );
}
