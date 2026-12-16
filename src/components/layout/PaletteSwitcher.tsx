"use client";

import { useState } from "react";
import { useThemeAttribute } from "./useThemeAttribute";
import {
  SITE_PALETTE_COOKIE,
  SITE_PALETTES,
  isSitePaletteId,
  setSitePaletteCookie,
  type SitePaletteId,
} from "@/content/theme/site-palette";

const ORDER: SitePaletteId[] = ["slate-lilac", "terracotta"];

export default function PaletteSwitcher({ current }: { current: SitePaletteId }) {
  const active = useThemeAttribute("data-site-palette", current, isSitePaletteId);
  const [saved, setSaved] = useState(true);

  function choose(id: SitePaletteId) {
    if (id === active) return;
    document.documentElement.setAttribute("data-site-palette", id);
    try {
      setSitePaletteCookie(id);
      setSaved(document.cookie.split("; ").includes(SITE_PALETTE_COOKIE + "=" + id));
    } catch {
      setSaved(false);
    }
  }

  return (
    <div
      className="grid gap-1 grid-cols-2 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-1 shadow-sm"
      role="group"
      aria-label="Palette de couleurs Revant"
    >
      {ORDER.map((id) => {
        const isActive = active === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => choose(id)}
            aria-pressed={isActive}
            aria-label={SITE_PALETTES[id].label}
            title={SITE_PALETTES[id].label}
            className={`inline-flex min-h-12 min-w-0 flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl px-1 py-2 text-xs sm:text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] ${
              isActive
                ? "border border-[var(--brand-accent)] bg-[var(--brand-accent-soft)] text-[var(--brand-text)] shadow-sm"
                : "border border-transparent text-[var(--brand-muted)] hover:bg-[var(--brand-accent-soft)]"
            }`}
          >
            <span
              className="h-3.5 w-3.5 rounded-full"
              style={{ backgroundColor: SITE_PALETTES[id].accent }}
              aria-hidden="true"
            />
            <span>{SITE_PALETTES[id].label}</span>
          </button>
        );
      })}
      {!saved && (
        <p role="status" className="col-span-2 text-xs text-brand-muted">
          Choix temporaire. Autorise les cookies pour le conserver.
        </p>
      )}
    </div>
  );
}
