"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import { useCallback, useSyncExternalStore } from "react";
import { Heart } from "lucide-react";

const STORAGE_KEY = "revant-favorites";
const EVENT_NAME = "revant-favorites-updated";

function snapshot() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "[]";
  } catch {
    return "[]";
  }
}

let cached: { raw: string; ids: string[] } | undefined;
function readFavorites(): string[] {
  const raw = snapshot();
  if (cached?.raw === raw) return cached.ids;
  let ids: string[] = [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed))
      ids = [
        ...new Set(
          parsed.filter(
            (value): value is string =>
              typeof value === "string" &&
              /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value),
          ),
        ),
      ].slice(-200);
  } catch {
    /* Favoris locaux illisibles. */
  }
  cached = { raw, ids };
  return ids;
}

export function useFavoriteIds() {
  return useSyncExternalStore(subscribe, readFavorites, () => null);
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT_NAME, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT_NAME, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Favoris stockés sur l’appareil. Les fiches sont actualisées à l’ouverture des favoris. */
export default function FavoriteButton({
  productId,
  variant = "round",
}: {
  productId: string;
  variant?: "round" | "square";
}) {
  const { t } = useRegion();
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
      : "market-heart h-11 w-11 rounded-full";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={liked}
      aria-label={liked ? t("Retirer des favoris") : t("Ajouter aux favoris")}
      className={`inline-flex shrink-0 items-center justify-center text-[var(--brand-text)] transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)] ${sizeClass}`}
    >
      <Heart
        size={variant === "square" ? 22 : 16}
        strokeWidth={1.8}
        fill={liked ? "currentColor" : "none"}
        aria-hidden="true"
      />
    </button>
  );
}
