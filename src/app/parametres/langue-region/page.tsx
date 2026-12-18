import SettingsFeaturePage from "@/components/layout/SettingsFeaturePage";
import RegionalSettings from "@/components/region/RegionalSettings";

export default function LanguageRegionSettingsPage() {
  return (
    <SettingsFeaturePage title="Langue et région" description="Personnalise l’affichage de Revant sur cet appareil.">
      <RegionalSettings />
    </SettingsFeaturePage>
  );
}
