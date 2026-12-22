"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import { Check } from "lucide-react";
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
    <div className="studio-palette" role="group" aria-label={t("Palette de couleurs Revant")}>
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
            className="studio-tint"
          >
            <span
              className="studio-chip"
              aria-hidden="true"
              style={{ backgroundColor: SITE_PALETTES[id].accent }}
            >
              <span style={{ backgroundColor: SITE_PALETTES[id].highlight }}>
                {isActive && <Check size={16} strokeWidth={3} color="#121212" />}
              </span>
            </span>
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
