import { Translated } from "@/components/region/RegionalProvider";
import SettingsFeaturePage from "@/components/layout/SettingsFeaturePage";
import ThemePicker from "@/components/layout/ThemePicker";
import PaletteSwitcher from "@/components/layout/PaletteSwitcher";
import { getDisplayMode } from "@/server/theme/display-mode";
import { getSitePalette } from "@/server/theme/site-palette";

export default async function ThemeSettingsPage() {
  const [mode, palette] = await Promise.all([getDisplayMode(), getSitePalette()]);
  return (
    <SettingsFeaturePage
      title="Thème et couleurs"
      backHref="/parametres/apparence"
      description="Aperçu immédiat. Ton choix reste sur cet appareil."
    >
      <ThemePicker current={mode} />
      <div className="mt-6 border-t border-brand-border pt-5">
        <h2 className="mb-3 font-bold"><Translated>Couleur d’accent</Translated></h2>
        <PaletteSwitcher current={palette} />
      </div>
    </SettingsFeaturePage>
  );
}
