import SettingsFeaturePage from "@/components/layout/SettingsFeaturePage";
import PaletteSwitcher from "@/components/layout/PaletteSwitcher";
import { getSitePalette } from "@/server/theme/site-palette";

export default async function BrandIdentitySettingsPage() {
  const current = await getSitePalette();
  return <SettingsFeaturePage backHref="/parametres/apparence" title="Identité visuelle" description="Choisis la couleur d’accent de Revant.">
    <PaletteSwitcher current={current} />
  </SettingsFeaturePage>;
}
