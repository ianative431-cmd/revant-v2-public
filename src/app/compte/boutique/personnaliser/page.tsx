import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getShopByOwnerId } from "@/server/shops/shops";
import { getPalettesForShopType } from "@/content/shops/color-palettes";
import PaletteCard from "./PaletteCard";
import ShopContactForm from "./ShopContactForm";
import ShopMediaForm from "./ShopMediaForm";

export default async function PersonnaliserBoutiquePage() {
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const shop = await getShopByOwnerId(supabase, user.id);

  if (!shop) {
    redirect("/boutiques/creer");
  }

  const palettes = getPalettesForShopType(shop);

  return (
    <main className="revant-seller-customize min-h-screen bg-brand-bg px-4 py-6 text-[var(--brand-text)] sm:py-10">
      <div className="revant-seller-customize-layout mx-auto w-full max-w-4xl">
        <Link
          href="/compte/boutique"
          className="inline-flex min-h-10 items-center rounded-full border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-2 text-xs font-semibold text-[var(--brand-muted)] transition hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)]"
        >
          <span aria-hidden="true" className="mr-2">←</span>
          Ma boutique
        </Link>

        <header className="mb-7 mt-5 border-b border-[var(--brand-border)] pb-5 sm:mb-8">
          <p className="text-[9px] font-extrabold uppercase tracking-[0.22em] text-[var(--brand-accent)]">
            Espace vendeur
          </p>
          <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
            Personnaliser {shop.name}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--brand-muted)]">
            Personnalise les informations, les couleurs et les visuels visibles sur la vitrine publique de ta boutique.
          </p>
        </header>

        <ShopContactForm
          countryCode={shop.country_code}
          phone={shop.phone}
          whatsapp={shop.whatsapp}
          instagram={shop.instagram}
          tiktok={shop.tiktok}
          snapchat={shop.snapchat}
        />

        <section className="mt-8" aria-labelledby="palette-title">
          <div className="mb-4">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-[var(--brand-accent)]">
              Ambiance de la vitrine
            </p>
            <h2 id="palette-title" className="mt-1 text-base font-extrabold text-[var(--brand-text)]">
              Palette de couleurs
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--brand-muted)]">
              Choisis une harmonie pour personnaliser les couleurs de ta boutique. La palette actuelle est signalée.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {palettes.map((palette) => (
              <PaletteCard
                key={palette.id}
                palette={palette}
                selected={shop.background_color === palette.id}
              />
            ))}
          </div>
        </section>

        <ShopMediaForm
          shopId={shop.id}
          userId={user.id}
          logoUrl={shop.logo_url}
          bannerUrl={shop.banner_url}
        />

        <aside className="mt-4 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4">
          <p className="mb-1 text-xs font-semibold text-[var(--brand-text)]">Autres options</p>
          <p className="text-xs leading-5 text-[var(--brand-muted)]">
            L&apos;image d&apos;arrière-plan personnalisée et la typographie seront ajoutées dans un prochain lot.
          </p>
        </aside>
      </div>
    </main>
  );
}
