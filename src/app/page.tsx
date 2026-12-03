import Link from "next/link";
import type { CSSProperties } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getActiveProducts } from "@/server/products/products";
import SiteHeader from "@/components/layout/SiteHeader";
import BottomNav from "@/components/layout/BottomNav";
import InfiniteProductFeed from "@/components/products/InfiniteProductFeed";
import HeroCarousel from "@/components/home/HeroCarousel";
import RevantPromoBanner from "@/components/home/RevantPromoBanner";

type Props = { searchParams: Promise<{ q?: string }> };

const HERO_SLIDES = [
  {
    id: "marketplace",
    eyebrow: "BOUTIQUES • DÉCOUVERTES • PROXIMITÉ",
    title: "DÉCOUVREZ DES PRODUITS DE QUALITÉ",
    description: "Achetez malin, près de chez vous.",
    ctaLabel: "EXPLORER LES PRODUITS",
    ctaHref: "#produits",
    image: null,
  },
  {
    id: "orange",
    eyebrow: "LES BONNES TROUVAILLES",
    title: "COMMENCENT ICI",
    description: "Des produits disponibles auprès des vendeurs de Revant.",
    ctaLabel: "VOIR LES PRODUITS",
    ctaHref: "#produits",
    image: null,
  },
  {
    id: "local",
    eyebrow: "ACHETER • DÉCOUVRIR • PROFITER",
    title: "TROUVEZ CE QU’IL VOUS FAUT",
    description: "Parcourez les annonces et découvrez les produits publiés.",
    ctaLabel: "DÉCOUVRIR MAINTENANT",
    ctaHref: "#produits",
    image: null,
  },
] as const;

const homeTheme = {
  "--brand-bg": "#080808",
  "--brand-surface": "#111111",
  "--brand-surface-raised": "#191919",
  "--brand-surface-soft": "#202020",
  "--brand-accent": "#FF914D",
  "--brand-accent-hover": "#FFAA70",
  "--brand-accent-soft": "#2A1B14",
  "--brand-accent-contrast": "#FFFFFF",
  "--brand-text": "#F4F1EB",
  "--brand-on-surface": "#F4F1EB",
  "--brand-border": "#303030",
  "--brand-muted": "#B8B8B8",
  "--brand-nav": "rgba(18,18,18,.84)",
} as CSSProperties;

export default async function Home({ searchParams }: Props) {
  const { q } = await searchParams;
  const term = q?.trim() ?? "";
  let products: Awaited<ReturnType<typeof getActiveProducts>> = [];
  let productsUnavailable = false;

  try {
    const supabase = await createSupabaseServerClient();
    products = await getActiveProducts(supabase, {
      limit: 24,
      searchTerm: term || undefined,
    });
  } catch {
    productsUnavailable = true;
  }

  return (
    <div
      className="revant-home-dark min-h-screen bg-[#080808] pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] text-[#F4F1EB]"
      style={homeTheme}
    >
      <SiteHeader />
      <HeroCarousel slides={HERO_SLIDES} />
      <RevantPromoBanner />

      <main id="produits" className="px-3 pb-10 pt-6 sm:px-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
            {term ? `Résultats pour « ${term} »` : "Produits à découvrir"}
          </h2>
          <Link href="#produits" className="shrink-0 text-sm font-semibold text-[var(--brand-accent)]">
            Voir tout →
          </Link>
        </div>

        {productsUnavailable ? (
          <div role="status" className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-5 py-10 text-center">
            <p className="text-sm font-semibold">Catalogue temporairement indisponible</p>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--brand-muted)]">
              Nous n’avons pas pu charger les produits. Réessaie dans quelques instants.
            </p>
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-5 py-10 text-center">
            <p className="text-sm font-semibold">
              {term ? "Aucun produit ne correspond à cette recherche." : "Les premiers produits arrivent bientôt."}
            </p>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--brand-muted)]">
              {term
                ? "Essaie un autre terme de recherche."
                : "Les produits réellement publiés par les boutiques apparaîtront ici avec leurs photos et leurs prix."}
            </p>
          </div>
        ) : (
          <InfiniteProductFeed initialProducts={products} category="" search={term} hideCategory />
        )}
      </main>

      <BottomNav />
    </div>
  );
}
