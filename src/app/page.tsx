import Form from "next/form";
import Link from "next/link";
import { Search, LayoutGrid } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/server/auth/session";
import { getActiveProducts } from "@/server/products/products";
import { getActiveCategories, type Category } from "@/server/catalog/categories";
import { resolveCatalogCategoryFilter } from "@/lib/catalog-category-filter.mjs";
import type { Product } from "@/types/product";
import BottomNav from "@/components/layout/BottomNav";
import HomeHeader from "@/components/home/HomeHeader";

import InfiniteProductFeed from "@/components/products/InfiniteProductFeed";

type Props = { searchParams: Promise<{ q?: string; categorie?: string }> };

export default async function Home({ searchParams }: Props) {
  const { q, categorie } = await searchParams;
  const term = q?.trim() ?? "";
  const categorySlug = categorie?.trim() ?? "";

  const userPromise = getCurrentUser();
  const categoryHref = (slug: string) => {
    const params = new URLSearchParams();
    if (term) params.set("q", term);
    if (slug) params.set("categorie", slug);
    return params.size ? "/?" + params.toString() : "/";
  };
  let categories: Category[] = [];

  let products: Product[] = [];

  let productsUnavailable = false;

  try {
    const supabase = await createSupabaseServerClient();

    const [catalog, initial] = await Promise.all([
      getActiveCategories(supabase)
        .then((rows) => ({ rows, failed: false }))
        .catch(() => ({ rows: [], failed: true })),
      categorySlug ? null : getActiveProducts(supabase, { limit: 24, searchTerm: term || undefined }),
    ]);
    categories = catalog.rows;
    const filter = resolveCatalogCategoryFilter(categorySlug, categories, catalog.failed);
    if (catalog.failed && categorySlug && !filter) throw new Error("Catégories indisponibles");
    products =
      initial ??
      (filter
        ? await getActiveProducts(supabase, { ...filter, limit: 24, searchTerm: term || undefined })
        : []);
  } catch {
    productsUnavailable = true;
  }

  const user = await userPromise;
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const rawName = [meta.full_name, meta.name, meta.first_name, meta.display_name].find(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  const displayName = rawName ? rawName.trim().split(/\s+/)[0] : null;

  const selectedCategory = categories.find((category) => category.slug === categorySlug) ?? null;
  const filtering = Boolean(term) || Boolean(categorySlug);
  const heading = term ? `Résultats pour « ${term} »` : selectedCategory ? selectedCategory.name : "Produits";
  const nothingToShow = !productsUnavailable && products.length === 0;

  return (
    <div className="min-h-screen bg-[var(--brand-bg)] pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] text-[var(--brand-text)]">
      <HomeHeader displayName={displayName} signedIn={Boolean(user)} />

      <main id="produits" className="mx-auto w-full max-w-5xl px-5 pt-5">
        <Form action="/" key={term} role="search" className="flex items-center gap-3">
          {categorySlug && <input type="hidden" name="categorie" value={categorySlug} />}
          <label className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-[var(--brand-surface)] px-4 shadow-sm focus-within:ring-2 focus-within:ring-[var(--brand-text)]">
            <input
              type="search"
              enterKeyHint="search"
              name="q"
              defaultValue={term}
              placeholder="Rechercher ici"
              aria-label="Rechercher des produits"
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--brand-muted)]"
            />
          </label>
          <button
            type="submit"
            aria-label="Rechercher"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-accent text-white"
          >
            <Search size={19} />
          </button>
          <Link
            href="/categories"
            aria-label="Parcourir toutes les catégories"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-surface)] shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)]"
          >
            <LayoutGrid size={18} strokeWidth={1.8} aria-hidden="true" />
          </Link>
        </Form>

        {categories.length > 0 && (
          <nav
            aria-label="Catégories"
            className="-mx-5 mt-4 flex gap-2.5 overflow-x-auto px-5 py-1 [scrollbar-width:none]"
          >
            <Link
              href={categoryHref("")}
              aria-current={!categorySlug ? "page" : undefined}
              className={`inline-flex h-10 shrink-0 items-center rounded-full px-6 text-sm font-semibold transition ${!categorySlug ? "bg-[var(--brand-text)] text-[var(--brand-bg)]" : "bg-[var(--brand-surface)] shadow-sm hover:bg-[var(--brand-surface-soft)]"}`}
            >
              Tous
            </Link>
            {categories.map((category) => {
              const active = category.slug === categorySlug;
              return (
                <Link
                  key={category.id}
                  href={categoryHref(category.slug)}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-10 shrink-0 items-center rounded-full px-6 text-sm font-semibold transition ${active ? "bg-[var(--brand-text)] text-[var(--brand-bg)]" : "bg-[var(--brand-surface)] shadow-sm hover:bg-[var(--brand-surface-soft)]"}`}
                >
                  {category.name}
                </Link>
              );
            })}
          </nav>
        )}

        {filtering && (
          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            <span>{selectedCategory?.name || "Toutes les catégories"}</span>
            <Link className="py-2 font-semibold text-brand-accent underline" href="/">
              Tout effacer
            </Link>
          </div>
        )}
        {productsUnavailable ? (
          <div
            role="status"
            className="mt-8 rounded-3xl bg-[var(--brand-surface)] px-5 py-10 text-center shadow-sm"
          >
            <p className="text-sm font-semibold">Catalogue temporairement indisponible</p>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--brand-muted)]">
              Nous n’avons pas pu charger les produits. Réessaie dans quelques instants.
            </p>
          </div>
        ) : nothingToShow ? (
          <div className="mt-8 rounded-3xl bg-[var(--brand-surface)] px-5 py-10 text-center shadow-sm">
            <p className="text-sm font-semibold">
              {filtering
                ? "Aucun produit ne correspond à cette recherche."
                : "Les premiers produits arrivent bientôt."}
            </p>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--brand-muted)]">
              {filtering
                ? "Essaie un autre terme ou une autre catégorie."
                : "Les produits réellement publiés par les boutiques apparaîtront ici avec leurs photos et leurs prix."}
            </p>
            {filtering && (
              <Link
                className="mt-4 inline-block rounded-full bg-brand-accent px-4 py-3 text-sm font-semibold text-white"
                href="/"
              >
                Voir tous les produits
              </Link>
            )}
          </div>
        ) : (
          <section aria-labelledby="resultats-titre">
            <h2 id="resultats-titre" className="mb-3 mt-6 text-xl font-bold tracking-tight">
              {filtering ? heading : "Nouveautés"}
            </h2>
            <InfiniteProductFeed
              key={JSON.stringify([categorySlug, term])}
              initialProducts={products}
              category={categorySlug}
              search={term}
            />
          </section>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
