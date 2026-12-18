/** Palettes globales du site Revant. Les identifiants historiques sont conservés
 * pour ne pas invalider les cookies déjà enregistrés chez les utilisateurs. */
export type SitePaletteId = keyof typeof SITE_PALETTES;

export const SITE_PALETTES = {
  lime: {
    highlight: "#a0f87c",
    label: "Vert citron",
    bg: "#f7f8f7",
    surface: "#ffffff",
    accent: "#256331",
    text: "#171916",
  },
  terracotta: {
    highlight: "#ffb27d",
    label: "Orange Tangerine",
    bg: "#FFFFFF",
    surface: "#FFFFFF",
    accent: "#b5410d",
    text: "#20252B",
  },
  "slate-lilac": {
    highlight: "#d0baff",
    label: "Violet Améthyste",
    bg: "#FFFFFF",
    surface: "#FFFFFF",
    accent: "#6940c6",
    text: "#171717",
  },
  brown: {
    label: "Marron",
    accent: "#74432d",
    highlight: "#d99f77",
    bg: "#faf5f1",
    surface: "#ffffff",
    text: "#171916",
  },
  gray: {
    label: "Gris",
    accent: "#495562",
    highlight: "#c2cbd4",
    bg: "#f4f6f8",
    surface: "#ffffff",
    text: "#171916",
  },
  sand: {
    label: "Jaune sable",
    accent: "#865b08",
    highlight: "#f5d275",
    bg: "#fffaeb",
    surface: "#ffffff",
    text: "#171916",
  },
  mint: {
    label: "Vert clair",
    accent: "#176544",
    highlight: "#9be8bc",
    bg: "#effaf3",
    surface: "#ffffff",
    text: "#171916",
  },
  beige: {
    label: "Beige",
    accent: "#705e49",
    highlight: "#e7d7bd",
    bg: "#faf7ef",
    surface: "#ffffff",
    text: "#171916",
  },
};

export const DEFAULT_SITE_PALETTE: SitePaletteId = "lime";
export const SITE_PALETTE_COOKIE = "revant-palette";

export function isSitePaletteId(value: string | undefined | null): value is SitePaletteId {
  return typeof value === "string" && Object.hasOwn(SITE_PALETTES, value);
}

export function setSitePaletteCookie(id: SitePaletteId) {
  document.cookie = `${SITE_PALETTE_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
}
