import SettingsFeatureControl from "@/components/layout/SettingsFeatureControl";
import SettingsFeaturePage from "@/components/layout/SettingsFeaturePage";

export default function LiquidGlassSettingsPage() {
  return (
    <SettingsFeaturePage
      backHref="/parametres/apparence"
      title="Effet Liquid Glass"
      description="Ajuste la transparence de la barre de navigation, des étiquettes produit et des paramètres."
    >
      <SettingsFeatureControl setting="glass" />
    </SettingsFeaturePage>
  );
}
