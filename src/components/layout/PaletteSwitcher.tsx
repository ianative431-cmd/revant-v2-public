"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import { useState } from "react";
import { useThemeAttribute } from "./useThemeAttribute";
import {
  SITE_PALETTE_COOKIE,
  SITE_PALETTES,
  isSitePaletteId,
  setSitePaletteCookie,
  type SitePaletteId,
} from "@/content/theme/site-palette";

const ORDER: SitePaletteId[] = Object.keys(SITE_PALETTES) as SitePaletteId[];

export default function PaletteSwitcher({ current }: { current: SitePaletteId }) {
  const { t } = useRegion();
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
      className="grid gap-1 grid-cols-2 sm:grid-cols-4 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-1 shadow-sm"
      role="group"
      aria-label={t("Palette de couleurs Revant")}
    >
      {ORDER.map((id) => {
        const isActive = active === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => choose(id)}
            aria-pressed={isActive}
            aria-label={t(SITE_PALETTES[id].label)}
            title={t(SITE_PALETTES[id].label)}
            className={`inline-flex min-h-12 min-w-0 flex-row sm:flex-col items-center justify-start sm:justify-center gap-2 sm:gap-1.5 rounded-xl px-2 sm:px-1 py-2 text-xs sm:text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] ${
              isActive
                ? "border border-[var(--brand-accent)] bg-[var(--brand-accent-soft)] text-[var(--brand-text)] shadow-sm"
                : "border border-transparent text-[var(--brand-muted)] hover:bg-[var(--brand-accent-soft)]"
            }`}
          >
            <span
              className="size-5 shrink-0 rounded-full border border-black/10"
              style={{
                background:
                  "linear-gradient(125deg," +
                  SITE_PALETTES[id].highlight +
                  " 55%," +
                  SITE_PALETTES[id].accent +
                  " 55%)",
              }}
              aria-hidden="true"
            />
            <span>{t(SITE_PALETTES[id].label)}</span>
          </button>
        );
      })}
      {!saved && (
        <p role="status" className="col-span-full text-xs text-brand-muted">
          {t("Choix temporaire. Autorise les cookies pour le conserver.")}
        </p>
      )}
    </div>
  );
}
