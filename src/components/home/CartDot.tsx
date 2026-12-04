"use client";

import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("revant-cart-updated", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("revant-cart-updated", onChange);
    window.removeEventListener("storage", onChange);
  };
}

function cartCount(): number {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem("revant-cart") || "[]");
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

/** Pastille rouge sur l'icône panier quand le panier n'est pas vide. */
export default function CartDot() {
  const count = useSyncExternalStore(subscribe, cartCount, () => 0);
  if (count <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white"
    />
  );
}
