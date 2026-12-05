import SettingsFeaturePage from "@/components/layout/SettingsFeaturePage";
import PaletteSwitcher from "@/components/layout/PaletteSwitcher";
import { getSitePalette } from "@/server/theme/site-palette";

export default async function BrandIdentitySettingsPage() {
  const current = await getSitePalette();
  return <SettingsFeaturePage title="Identité visuelle" description="Choisis la couleur d’accent de Revant. La luminosité suit indépendamment les réglages du téléphone.">
    <PaletteSwitcher current={current} />
  </SettingsFeaturePage>;
}
