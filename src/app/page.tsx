import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/server/auth/session";
import { getActiveProducts } from "@/server/products/products";
import { getActiveCategories, type Category } from "@/server/catalog/categories";
import { resolveCatalogCategoryFilter } from "@/lib/catalog-category-filter.mjs";
import { referenceTheme } from "@/lib/reference-theme";
import type { Product } from "@/types/product";
import BottomNav from "@/components/layout/BottomNav";
import HomeHeader from "@/components/home/HomeHeader";
import ProductCard from "@/components/products/ProductCard";
import InfiniteProductFeed from "@/components/products/InfiniteProductFeed";

type Props = { searchParams: Promise<{ q?: string; categorie?: string }> };

type Block = { key: string; title: string; href: string; products: Product[] };

function SectionHead({ title, href }: { title: string; href: string }) {
  return (
    <div className="mb-3 mt-7 flex items-center justify-between gap-3">
      <h2 className="text-lg font-bold tracking-tight">{title}</h2>
      <Link href={href} className="shrink-0 text-xs font-medium text-[var(--brand-text)] underline-offset-4 hover:underline">
        Voir tout
      </Link>
    </div>
  );
}

function Grid({ products }: { products: Product[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export default async function Home({ searchParams }: Props) {
  const { q, categorie } = await searchParams;
  const term = q?.trim() ?? "";
  const categorySlug = categorie?.trim() ?? "";

  const user = await getCurrentUser();
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const rawName = [meta.full_name, meta.name, meta.first_name, meta.display_name].find(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  const displayName = rawName ? rawName.trim().split(/\s+/)[0] : null;

  let unreadCount = 0;
  let categories: Category[] = [];
  const blocks: Block[] = [];
  let products: Product[] = [];
  let shownIds: string[] = [];
  let productsUnavailable = false;

  try {
    const supabase = await createSupabaseServerClient();

    if (user) {
      try {
        const { count } = await supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .is("read_at", null);
        unreadCount = count ?? 0;
      } catch {
        unreadCount = 0;
      }
    }

    let categoriesUnavailable = false;
    try {
      categories = await getActiveCategories(supabase);
    } catch {
      categories = [];
      categoriesUnavailable = true;
    }

    const isFiltering = Boolean(term) || Boolean(categorySlug);

    if (isFiltering) {
      const filter = categorySlug
        ? resolveCatalogCategoryFilter(categorySlug, categories, categoriesUnavailable)
        : {};
      products = filter
        ? await getActiveProducts(supabase, {
            ...filter,
            limit: 24,
            searchTerm: term || undefined,
          })
        : [];
    } else {
      const popular = await getActiveProducts(supabase, { limit: 4, inStockOnly: true });
      const popularIds = popular.map((product) => product.id);
      if (popular.length > 0) {
        blocks.push({ key: "popular", title: "Populaires", href: "#tous", products: popular });
      }

      const byCategory = await Promise.all(
        categories.slice(0, 4).map(async (category) => ({
          category,
          items: await getActiveProducts(supabase, {
            categoryId: category.id,
            limit: 4,
            inStockOnly: true,
            excludeIds: popularIds,
          }),
        })),
      );
      for (const { category, items } of byCategory.filter((entry) => entry.items.length > 0).slice(0, 2)) {
        blocks.push({
          key: category.id,
          title: category.name,
          href: `/?categorie=${encodeURIComponent(category.slug)}`,
          products: items,
        });
      }

      shownIds = blocks.flatMap((block) => block.products.map((product) => product.id));
      products = await getActiveProducts(supabase, { limit: 24, excludeIds: shownIds });
    }
  } catch {
    productsUnavailable = true;
  }

  const selectedCategory = categories.find((category) => category.slug === categorySlug) ?? null;
  const filtering = Boolean(term) || Boolean(categorySlug);
  const heading = term
    ? `Résultats pour « ${term} »`
    : selectedCategory
      ? selectedCategory.name
      : "Produits";
  const nothingToShow = !productsUnavailable && products.length === 0 && blocks.length === 0;

  return (
    <div
      className="min-h-screen bg-[var(--brand-bg)] pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] text-[var(--brand-text)]"
      style={referenceTheme}
    >
      <HomeHeader displayName={displayName} signedIn={Boolean(user)} unreadCount={unreadCount} />

      <main id="produits" className="mx-auto w-full max-w-5xl px-5 pt-5">
        <form action="/" method="get" role="search" className="flex items-center gap-3">
          <label className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-[var(--brand-surface)] px-4 shadow-sm focus-within:ring-2 focus-within:ring-[var(--brand-text)]">
            <Search size={18} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
            <input
              name="q"
              defaultValue={term}
              placeholder="Rechercher ici"
              aria-label="Rechercher des produits"
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--brand-muted)]"
            />
          </label>
          <Link
            href="/categories"
            aria-label="Parcourir toutes les catégories"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-surface)] shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)]"
          >
            <SlidersHorizontal size={18} strokeWidth={1.8} aria-hidden="true" />
          </Link>
        </form>

        {categories.length > 0 && (
          <nav aria-label="Catégories" className="-mx-5 mt-4 flex gap-2.5 overflow-x-auto px-5 py-1 [scrollbar-width:none]">
            <Link
              href="/"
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
                  href={`/?categorie=${encodeURIComponent(category.slug)}`}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-10 shrink-0 items-center rounded-full px-6 text-sm font-semibold transition ${active ? "bg-[var(--brand-text)] text-[var(--brand-bg)]" : "bg-[var(--brand-surface)] shadow-sm hover:bg-[var(--brand-surface-soft)]"}`}
                >
                  {category.name}
                </Link>
              );
            })}
          </nav>
        )}

        {productsUnavailable ? (
          <div role="status" className="mt-8 rounded-3xl bg-[var(--brand-surface)] px-5 py-10 text-center shadow-sm">
            <p className="text-sm font-semibold">Catalogue temporairement indisponible</p>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--brand-muted)]">
              Nous n’avons pas pu charger les produits. Réessaie dans quelques instants.
            </p>
          </div>
        ) : nothingToShow ? (
          <div className="mt-8 rounded-3xl bg-[var(--brand-surface)] px-5 py-10 text-center shadow-sm">
            <p className="text-sm font-semibold">
              {filtering ? "Aucun produit ne correspond à cette recherche." : "Les premiers produits arrivent bientôt."}
            </p>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--brand-muted)]">
              {filtering
                ? "Essaie un autre terme ou une autre catégorie."
                : "Les produits réellement publiés par les boutiques apparaîtront ici avec leurs photos et leurs prix."}
            </p>
          </div>
        ) : filtering ? (
          <section aria-labelledby="resultats-titre">
            <h2 id="resultats-titre" className="mb-3 mt-7 text-lg font-bold tracking-tight">{heading}</h2>
            <InfiniteProductFeed initialProducts={products} category={categorySlug} search={term} />
          </section>
        ) : (
          <>
            {blocks.map((block) => (
              <section key={block.key} aria-label={block.title}>
                <SectionHead title={block.title} href={block.href} />
                <Grid products={block.products} />
              </section>
            ))}
            {products.length > 0 && (
              <section id="tous" aria-label="Tous les produits">
                <div className="mb-3 mt-8 flex items-center justify-between">
                  <h2 className="text-lg font-bold tracking-tight">{blocks.length > 0 ? "Plus à découvrir" : "Produits à découvrir"}</h2>
                </div>
                <InfiniteProductFeed initialProducts={products} category="" search="" excludeIds={shownIds} />
              </section>
            )}
          </>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
