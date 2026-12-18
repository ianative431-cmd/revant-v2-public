import { Translated } from "@/components/region/RegionalProvider";
import Link from "next/link";
import { ChevronRight, Moon, Palette, Sparkles } from "lucide-react";
import SettingsFeaturePage from "@/components/layout/SettingsFeaturePage";

const ITEMS = [
  { href: "/parametres/apparence/theme", title: "Thème et couleurs", description: "Automatique, clair ou sombre", Icon: Moon },
  { href: "/parametres/apparence/liquid-glass", title: "Effet Liquid Glass", description: "Transparence de la barre, des étiquettes produit et des paramètres", Icon: Sparkles },
  { href: "/parametres/apparence/identite-visuelle", title: "Identité visuelle", description: "Personnaliser la palette de couleurs de Revant", Icon: Palette },
];

export default function ApparenceSettingsPage() {
  return <SettingsFeaturePage title="Apparence" description="Choisis le mode, les couleurs et la transparence de Revant.">
    <div className="divide-y divide-brand-border">
      {ITEMS.map(({ href, title, description, Icon }) => <Link key={href} href={href} className="flex min-h-[72px] items-center gap-3 py-3 first:pt-0 last:pb-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-accent">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-bg text-brand-accent"><Icon size={19} /></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold"><Translated>{title}</Translated></span><span className="mt-0.5 block text-xs text-brand-muted"><Translated>{description}</Translated></span></span>
        <ChevronRight size={17} className="text-brand-muted" />
      </Link>)}
    </div>
  </SettingsFeaturePage>;
}
