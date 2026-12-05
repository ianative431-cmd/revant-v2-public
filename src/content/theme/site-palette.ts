/** Palettes globales du site Revant. Les identifiants historiques sont conservés
 * pour ne pas invalider les cookies déjà enregistrés chez les utilisateurs. */
export type SitePaletteId = "terracotta" | "slate-lilac";

export const SITE_PALETTES: Record<
  SitePaletteId,
  { label: string; bg: string; surface: string; accent: string; text: string }
> = {
  terracotta: {
    label: "Orange Tangerine",
    bg: "#FFFFFF",
    surface: "#FFFFFF",
    accent: "#F46A18",
    text: "#20252B",
  },
  "slate-lilac": {
    label: "Violet Améthyste",
    bg: "#FFFFFF",
    surface: "#FFFFFF",
    accent: "#7C3AED",
    text: "#171717",
  },
};

export const DEFAULT_SITE_PALETTE: SitePaletteId = "slate-lilac";
export const SITE_PALETTE_COOKIE = "revant-palette";

export function isSitePaletteId(value: string | undefined | null): value is SitePaletteId {
  return value === "terracotta" || value === "slate-lilac";
}

export function setSitePaletteCookie(id: SitePaletteId) {
  document.cookie = `${SITE_PALETTE_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
}
