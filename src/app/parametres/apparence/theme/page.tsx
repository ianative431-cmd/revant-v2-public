import SettingsFeaturePage from "@/components/layout/SettingsFeaturePage";
import { Monitor } from "lucide-react";

export default function ThemeSettingsPage() {
  return <SettingsFeaturePage title="Thème et luminosité" description="Revant suit automatiquement l’apparence de ton appareil.">
    <div className="flex items-center gap-3 rounded-2xl border border-brand-border bg-brand-surface p-4">
      <Monitor size={20} aria-hidden="true" />
      <div><p className="text-sm font-semibold">Automatique</p><p className="mt-1 text-xs text-brand-muted">Le mode clair ou sombre suit les réglages du téléphone, sans configuration dans Revant.</p></div>
    </div>
  </SettingsFeaturePage>;
}
