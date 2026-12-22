"use client";

import { ChevronRight, Moon, Palette, Sparkles, Type, Zap, type LucideIcon } from "lucide-react";
import { useRegion } from "@/components/region/RegionalProvider";
import RegionalSettings from "@/components/region/RegionalSettings";
import { isDisplayMode, type DisplayMode } from "@/content/theme/display-mode";
import { SITE_PALETTES, isSitePaletteId, type SitePaletteId } from "@/content/theme/site-palette";
import { LocalTabLink } from "./LocalTabs";
import { useThemeAttribute } from "./useThemeAttribute";
import SettingsFeaturePage from "./SettingsFeaturePage";
import SettingsFeatureControl from "./SettingsFeatureControl";
import ThemePicker from "./ThemePicker";
import PaletteSwitcher from "./PaletteSwitcher";

export type InitialTheme = { mode: DisplayMode; palette: SitePaletteId };
const appearance = "/parametres/apparence";
const display = "/parametres/affichage";
const features = {
  theme: [appearance + "/theme", "Thème et couleurs", "Automatique, clair ou sombre", Moon],
  glass: [
    appearance + "/liquid-glass",
    "Effet Liquid Glass",
    "Transparence de la barre, des étiquettes produit et des paramètres",
    Sparkles,
  ],
  palette: [
    appearance + "/identite-visuelle",
    "Identité visuelle",
    "Personnaliser la palette de couleurs de Revant",
    Palette,
  ],
  motion: [display + "/animations", "Animations", "Vitesse des transitions et mouvements", Zap],
  text: [display + "/taille-texte", "Taille du texte", "Confort de lecture et taille générale", Type],
} satisfies Record<string, [string, string, string, LucideIcon]>;
const regional = "/parametres/langue-region";
export const localSettings = new Set([
  appearance,
  display,
  regional,
  ...Object.values(features).map(([href]) => href),
]);

function Index({ items }: { items: (keyof typeof features)[] }) {
  const { t } = useRegion();
  return (
    <div className="studio-index">
      {items.map((key) => {
        const [href, title, description, Icon] = features[key];
        return (
          <LocalTabLink key={href} href={href} prefetch={false}>
            <span>
              <Icon size={21} aria-hidden />
            </span>
            <div>
              <strong>{t(title)}</strong>
              <p>{t(description)}</p>
            </div>
            <ChevronRight size={18} aria-hidden />
          </LocalTabLink>
        );
      })}
    </div>
  );
}

export function ThemePreview({ mode, palette }: InitialTheme) {
  const { t } = useRegion();
  const selected = useThemeAttribute("data-site-palette", palette, isSitePaletteId);
  const current = useThemeAttribute("data-theme-mode", mode, isDisplayMode);
  const color = SITE_PALETTES[selected];
  return (
    <div className="studio-preview" style={{ backgroundColor: color.accent }}>
      <svg
        viewBox="0 0 240 155"
        preserveAspectRatio="xMaxYMid slice"
        fill="none"
        stroke={color.highlight}
        strokeWidth="1.6"
        aria-hidden
      >
        {Array.from({ length: 15 }, (_, i) => (
          <ellipse
            key={i}
            cx={205 + i * 1.7}
            cy={-3 + i * 2.6}
            rx={30 + i * 8}
            ry={29 + i * 9}
            transform="rotate(36 205 0)"
          />
        ))}
      </svg>
      <span style={{ color: color.highlight }}>REVANT</span>
      <strong>{t(color.label)}</strong>
      <small>{t(current === "dark" ? "Sombre" : current === "light" ? "Clair" : "Auto")}</small>
    </div>
  );
}

export default function SettingsViews({ path, mode, palette }: InitialTheme & { path: string }) {
  const { t } = useRegion();
  const preview = <ThemePreview mode={mode} palette={palette} />;
  if (path === regional)
    return (
      <SettingsFeaturePage
        title="Langue et région"
        description="Personnalise l’affichage de Revant sur cet appareil."
      >
        <RegionalSettings />
      </SettingsFeaturePage>
    );
  if (path === appearance)
    return (
      <SettingsFeaturePage
        title="Apparence"
        description="Choisis le mode, les couleurs et la transparence de Revant."
      >
        {preview}
        <Index items={["theme", "glass", "palette"]} />
      </SettingsFeaturePage>
    );
  if (path === display)
    return (
      <SettingsFeaturePage
        title="Affichage et interactions"
        description="Personnalise le confort d’utilisation."
      >
        <div className="studio-type" aria-hidden>
          <span>Aa</span>
          <span>Aa</span>
          <span>Aa</span>
        </div>
        <Index items={["motion", "text"]} />
      </SettingsFeaturePage>
    );
  if (path === features.theme[0] || path === features.palette[0]) {
    const full = path === features.theme[0];
    return (
      <SettingsFeaturePage
        title={full ? "Thème et couleurs" : "Identité visuelle"}
        backHref={appearance}
        description="Aperçu immédiat. Ton choix reste sur cet appareil."
      >
        {preview}
        {full && <ThemePicker current={mode} />}
        <h2 className="mt-4 mb-3 text-base font-bold">{t("Couleur d’accent")}</h2>
        <PaletteSwitcher current={palette} />
      </SettingsFeaturePage>
    );
  }
  const key = path === features.glass[0] ? "glass" : path === features.motion[0] ? "motion" : "text";
  return (
    <SettingsFeaturePage
      backHref={key === "glass" ? appearance : display}
      title={features[key][1]}
      description={features[key][2]}
    >
      <SettingsFeatureControl setting={key} />
    </SettingsFeaturePage>
  );
}
