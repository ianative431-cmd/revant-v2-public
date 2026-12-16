import Image from "next/image";
import CatalogSearch from "@/components/home/CatalogSearch";
import { catalogOptions, catalogParams } from "@/lib/catalog-options.mjs";
import Link from "next/link";
import { Sparkles, ArrowUpRight } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/server/auth/session";
import { getActiveProducts } from "@/server/products/products";
import { getActiveCategories, type Category } from "@/server/catalog/categories";
import { resolveCatalogCategoryFilter } from "@/lib/catalog-category-filter.mjs";
import type { Product } from "@/types/product";
import BottomNav from "@/components/layout/BottomNav";
import HomeHeader from "@/components/home/HomeHeader";

import InfiniteProductFeed from "@/components/products/InfiniteProductFeed";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Home({ searchParams }: Props) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") params.set(name, value);
  }
  const options = catalogOptions(params);
  const filterQuery = catalogParams(options).toString();
  const term = params.get("q")?.trim().slice(0, 120) ?? "";
  const categorySlug = params.get("categorie")?.trim() ?? "";
  const browse = params.get("vue") === "catalogue";
  const productQuery = { ...options, limit: 24, searchTerm: term || undefined };

  const userPromise = getCurrentUser();
  const categoryHref = (slug: string) => {
    const params = new URLSearchParams(filterQuery);
    if (browse) params.set("vue", "catalogue");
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
      categorySlug ? null : getActiveProducts(supabase, productQuery),
    ]);
    categories = catalog.rows;
    const filter = resolveCatalogCategoryFilter(categorySlug, categories, catalog.failed);
    if (catalog.failed && categorySlug && !filter) throw new Error("Catégories indisponibles");
    products = initial ?? (filter ? await getActiveProducts(supabase, { ...filter, ...productQuery }) : []);
  } catch {
    productsUnavailable = true;
  }

  const user = await userPromise;
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const rawName = [meta.full_name, meta.name, meta.first_name, meta.display_name].find(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  const displayName = rawName ? rawName.trim().split(/\s+/)[0] : null;

  const avatar =
    typeof meta.avatar_url === "string" &&
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    meta.avatar_url.startsWith(
      process.env.NEXT_PUBLIC_SUPABASE_URL + "/storage/v1/object/public/avatars/" + user?.id + "/",
    )
      ? meta.avatar_url
      : undefined;
  const selectedCategory = categories.find((category) => category.slug === categorySlug) ?? null;
  const filtering = Boolean(term || categorySlug || filterQuery || browse);
  const heading = term
    ? `Résultats pour « ${term} »`
    : selectedCategory
      ? selectedCategory.name
      : "Tous les articles";
  const nothingToShow = !productsUnavailable && products.length === 0;

  return (
    <div className="market-catalog">
      <main id="produits" className="market-content">
        {!filtering && <HomeHeader avatar={avatar} displayName={displayName} signedIn={Boolean(user)} />}
        <CatalogSearch
          key={JSON.stringify([categorySlug, term, filterQuery, browse])}
          term={term}
          category={categorySlug}
          options={filterQuery}
        />
        {!filtering && (
          <section className="market-hero">
            <Image src="/images/hero/revant-mode.webp" alt="" fill unoptimized preload />
            <h1>
              Donne une
              <br />
              seconde vie
              <br />à <em>ton style.</em>
            </h1>
            <Link href="/vendre">
              Vendre <ArrowUpRight size={18} aria-hidden />
            </Link>
          </section>
        )}
        {categories.length > 0 && (
          <nav className="market-categories" aria-label="Catégories">
            {[{ id: "all", name: "Tout", slug: "" }, ...categories].map(({ id, slug, name }) => (
              <Link
                key={id}
                href={categoryHref(slug)}
                aria-current={slug === categorySlug ? "page" : undefined}
              >
                {slug === categorySlug && <Sparkles size={17} aria-hidden />}
                {name}
              </Link>
            ))}
          </nav>
        )}
        <div className="market-section-title">
          <h2 id="resultats-titre">{filtering ? heading : "Nouveautés"}</h2>
          <Link href={filtering ? "/" : "/?vue=catalogue"}>
            {filtering
              ? browse && !term && !categorySlug && !filterQuery
                ? "Accueil"
                : "Tout effacer"
              : "Tout voir"}
          </Link>
        </div>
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
            <InfiniteProductFeed
              key={JSON.stringify([categorySlug, term, filterQuery])}
              options={filterQuery}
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
