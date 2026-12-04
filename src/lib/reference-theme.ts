import type { CSSProperties } from "react";

/**
 * Palette claire des maquettes de référence (accueil + fiche produit) :
 * fond gris très clair, cartes blanches, boutons noirs. Les composants
 * continuent de lire les variables --brand-*, ce qui évite toute couleur
 * codée en dur et laisse les autres pages inchangées.
 */
export const referenceTheme = {
  "--brand-bg": "#ECECEC",
  "--brand-surface": "#FFFFFF",
  "--brand-surface-raised": "#FFFFFF",
  "--brand-surface-soft": "#F3F3F3",
  "--brand-accent": "#0A0A0A",
  "--brand-accent-hover": "#2B2B2B",
  "--brand-accent-soft": "#E4E4E4",
  "--brand-accent-contrast": "#FFFFFF",
  "--brand-text": "#0A0A0A",
  "--brand-on-surface": "#0A0A0A",
  "--brand-border": "#DEDEDE",
  "--brand-muted": "#8A8A8A",
  "--brand-nav": "#0A0A0A",
} as CSSProperties;
