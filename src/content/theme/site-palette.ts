/** Palettes globales du site Revant. Les identifiants historiques sont conservés
 * pour ne pas invalider les cookies déjà enregistrés chez les utilisateurs. */
export type SitePaletteId = "lime" | "terracotta" | "slate-lilac";

export const SITE_PALETTES: Record<
  SitePaletteId,
  { label: string; bg: string; surface: string; accent: string; text: string }
> = {
  lime: {
    label: "Vert citron",
    bg: "#f7f8f7",
    surface: "#ffffff",
    accent: "#256331",
    text: "#171916",
  },
  terracotta: {
    label: "Orange Tangerine",
    bg: "#FFFFFF",
    surface: "#FFFFFF",
    accent: "#b5410d",
    text: "#20252B",
  },
  "slate-lilac": {
    label: "Violet Améthyste",
    bg: "#FFFFFF",
    surface: "#FFFFFF",
    accent: "#6940c6",
    text: "#171717",
  },
};

export const DEFAULT_SITE_PALETTE: SitePaletteId = "lime";
export const SITE_PALETTE_COOKIE = "revant-palette";

export function isSitePaletteId(value: string | undefined | null): value is SitePaletteId {
  return value === "lime" || value === "terracotta" || value === "slate-lilac";
}

export function setSitePaletteCookie(id: SitePaletteId) {
  document.cookie = `${SITE_PALETTE_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
}
