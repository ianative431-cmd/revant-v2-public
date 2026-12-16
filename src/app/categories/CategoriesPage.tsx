import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import SiteHeader from "@/components/layout/SiteHeader";
import BottomNav from "@/components/layout/BottomNav";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { categoryDirectory } from "@/server/catalog/categories";
import { getCategoryCoverImage } from "@/content/products/category-cover-images";

export const dynamic = "force-dynamic";

const virtualCategories = [
  { slug: "mode", name: "Mode", description: "Vêtements homme et femme", image_url: null },
  { slug: "parfums", name: "Parfums", description: "Eaux de parfum et fragrances", image_url: null },
];

const categoryDescriptions: Record<string, string> = {
  electronique: "Téléphones, informatique, accessoires et appareils connectés.",
  maison: "Mobilier, décoration, ustensiles et équipements pour la maison.",
  beaute: "Soins, cosmétiques et accessoires de beauté du quotidien.",
  sport: "Équipements, vêtements et accessoires pour vos activités sportives.",
  auto: "Pièces, accessoires et équipements pour véhicules.",
  restaurants: "Menus, plats et spécialités proposés par les restaurants partenaires.",
  alimentation: "Produits alimentaires, boissons et spécialités du quotidien.",
  electromenager: "Appareils ménagers et équipements pratiques pour la maison.",
};

export default async function CategoriesPage() {
  let categories: Awaited<ReturnType<typeof categoryDirectory>> = [];
  let categoriesUnavailable = false;
  try {
    categories = await categoryDirectory(await createSupabaseServerClient());
  } catch {
    categories = [];
    categoriesUnavailable = true;
  }

  const items = categoriesUnavailable
    ? virtualCategories.map((item) => ({ ...item, count: null }))
    : categories.map((item) => ({
        ...item,
        description:
          item.description?.trim() ||
          categoryDescriptions[item.slug] ||
          "Découvre les articles des boutiques Revant.",
      }));
  return (
    <div className="revant-category-page min-h-screen bg-brand-bg pb-28 text-brand-text">
      <SiteHeader />
      <main className="revant-category-page__main px-4 pb-10 pt-5 sm:pt-9">
        <div className="mx-auto max-w-6xl">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full text-sm font-medium text-[var(--brand-muted)] transition hover:text-brand-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-accent)]"
          >
            <span aria-hidden="true">←</span>
            Accueil
          </Link>

          <header className="mb-6 mt-6">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-brand-accent">
              Catalogue Revant
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Catégories</h1>
            <p className="mt-2 text-sm text-brand-muted">
              {!items.length
                ? "Aucune catégorie disponible pour le moment."
                : items.some((item) => item.count === null)
                  ? "Choisis une catégorie pour découvrir les produits."
                  : "Les catégories avec le plus d’articles apparaissent en premier."}
            </p>
          </header>
          {categoriesUnavailable && (
            <p
              role="status"
              className="mt-6 rounded-2xl border border-brand-border bg-brand-surface px-4 py-3 text-xs leading-relaxed text-brand-muted"
            >
              La liste complète des catégories est temporairement indisponible. Les catégories principales
              restent accessibles.
            </p>
          )}
          <section aria-label="Explorer par catégorie">
            <div className="revant-category-directory-grid grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {items.map((item) => {
                const photo = getCategoryCoverImage(item.slug, item.image_url);
                return (
                  <Link
                    key={item.slug}
                    href={`/?categorie=${encodeURIComponent(item.slug)}#produits`}
                    aria-label={`Voir les produits de la catégorie ${item.name}`}
                    className="revant-category-directory-card group overflow-hidden rounded-[22px] border border-[var(--brand-border)] bg-[var(--brand-surface)] shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-[0_16px_36px_rgba(20,43,69,0.12)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-accent)]"
                  >
                    <div className="relative aspect-[1.18] overflow-hidden bg-brand-bg sm:aspect-[1.25]">
                      <div
                        role="img"
                        aria-label={`Illustration de la catégorie ${item.name}`}
                        className={`absolute inset-0 transition duration-500 group-hover:scale-105 ${photo ? "bg-cover bg-center" : "bg-gradient-to-br from-[var(--brand-accent)] to-[#201f30]"}`}
                        style={photo ? { backgroundImage: `url("${photo}")` } : undefined}
                      >
                        {!photo && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 flex items-center justify-center pb-3 text-6xl font-black text-white/20"
                          >
                            {item.name.slice(0, 1).toLocaleUpperCase("fr")}
                          </span>
                        )}
                      </div>
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-transparent"
                      />
                      <span className="absolute bottom-3 left-3 right-3 text-sm font-extrabold tracking-tight text-white drop-shadow sm:bottom-4 sm:left-4 sm:text-base">
                        {item.name}
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-black/20 text-sm font-semibold text-white backdrop-blur-sm transition group-hover:translate-x-0.5 group-hover:bg-brand-accent sm:right-4 sm:top-4"
                      >
                        <ArrowUpRight size={16} />
                      </span>
                    </div>
                    <div className="flex min-h-[92px] flex-col justify-between p-3 sm:min-h-[104px] sm:p-4">
                      {item.description ? (
                        <p className="line-clamp-2 text-xs leading-5 text-[var(--brand-muted)] sm:text-sm">
                          {item.description}
                        </p>
                      ) : (
                        <p className="text-xs text-[var(--brand-muted)]">Découvre notre sélection</p>
                      )}
                      <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-extrabold text-brand-accent sm:text-xs">
                        {item.count === null
                          ? "Voir les produits"
                          : item.count === 0
                            ? "Aucun article"
                            : item.count + " article" + (item.count > 1 ? "s" : "")}
                        <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">
                          →
                        </span>
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
