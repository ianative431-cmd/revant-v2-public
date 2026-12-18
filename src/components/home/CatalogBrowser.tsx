"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import { startTransition, useOptimistic, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { Product } from "@/types/product";
import CatalogSearch from "./CatalogSearch";
import ProductCard from "@/components/products/ProductCard";
import InfiniteProductFeed from "@/components/products/InfiniteProductFeed";

type Props = {
  categories: { id: string; name: string; slug: string }[];
  products: Product[];
  productsUnavailable: boolean;
  categorySlug: string;
  browse: boolean;
  term: string;
  filterQuery: string;
  header: ReactNode;
  hero: ReactNode;
};

export default function CatalogBrowser(props: Props) {
  const { t } = useRegion();
  const { categories, products, productsUnavailable, header, hero } = props;
  const router = useRouter();
  const [pending, setPending] = useOptimistic<Pick<
    Props,
    "categorySlug" | "browse" | "term" | "filterQuery"
  > | null>(null);
  const { categorySlug, browse, term, filterQuery } = pending ?? props;
  const categoryHref = (slug: string) => {
    const params = new URLSearchParams(filterQuery);
    if (browse) params.set("vue", "catalogue");
    if (term) params.set("q", term);
    if (slug) params.set("categorie", slug);
    return params.size ? "/?" + params.toString() : "/";
  };

  function choose(event: { preventDefault: () => void }, slug: string, all: boolean, clear = false) {
    event.preventDefault();
    const href = clear ? (all ? "/?vue=catalogue" : "/") : categoryHref(slug);
    startTransition(() => {
      setPending({
        categorySlug: slug,
        browse: all,
        term: clear ? "" : term,
        filterQuery: clear ? "" : filterQuery,
      });
      router.push(href);
    });
  }
  const selectedCategory = categories.find((item) => item.slug === categorySlug);
  const filtering = Boolean(term || categorySlug || filterQuery || browse);
  const heading = term ? `${t("Résultats pour")} « ${term} »` : (t(selectedCategory?.name ?? "Tous les articles"));
  const nothingToShow = !productsUnavailable && products.length === 0;
  // The server still resolves the full list. Only display already known matches in the meantime.
  const matches =
    pending && categorySlug ? products.filter((item) => item.category_id === selectedCategory?.id) : products;
  return (
    <>
      {!filtering && header}
      <CatalogSearch
        key={JSON.stringify([categorySlug, term, filterQuery, browse])}
        term={term}
        category={categorySlug}
        options={filterQuery}
      />
      {!filtering && hero}
      {categories.length > 0 && (
        <nav className="market-categories" aria-label={t("Catégories")}>
          {[{ id: "all", name: t("Tout"), slug: "" }, ...categories].map(({ id, slug, name }) => (
            <Link
              key={id}
              href={categoryHref(slug)}
              prefetch={false}
              onNavigate={(event) => choose(event, slug, browse)}
              aria-current={slug === categorySlug ? "page" : undefined}
            >
              {slug === categorySlug && <Sparkles size={17} aria-hidden />}
              {t(name)}
            </Link>
          ))}
        </nav>
      )}
      <div className="market-section-title">
        <h2 id="resultats-titre">{filtering ? heading : t("Nouveautés")}</h2>
        <Link
          prefetch={false}
          href={filtering ? "/" : "/?vue=catalogue"}
          onNavigate={(event) => choose(event, "", !filtering, true)}
        >
          {filtering
            ? browse && !term && !categorySlug && !filterQuery
              ? t("Accueil")
              : t("Tout effacer")
            : t("Tout voir")}
        </Link>
      </div>
      {pending ? (
        <div
          aria-busy="true"
          className="revant-product-feed-grid grid w-full min-w-0 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
        >
          {matches.map((product, index) => (
            <ProductCard key={product.id} product={product} eager={index < 2} />
          ))}
          {!matches.length && (
            <p className="col-span-full py-6 text-center text-sm text-brand-muted" role="status">
              {t("Recherche des articles…")}
            </p>
          )}
        </div>
      ) : productsUnavailable ? (
        <div
          role="status"
          className="mt-8 rounded-3xl bg-[var(--brand-surface)] px-5 py-10 text-center shadow-sm"
        >
          <p className="text-sm font-semibold">{t("Catalogue temporairement indisponible")}</p>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--brand-muted)]">
            {t("Nous n’avons pas pu charger les produits. Réessaie dans quelques instants.")}
          </p>
        </div>
      ) : nothingToShow ? (
        <div className="mt-8 rounded-3xl bg-[var(--brand-surface)] px-5 py-10 text-center shadow-sm">
          <p className="text-sm font-semibold">
            {filtering
              ? t("Aucun produit ne correspond à cette recherche.")
              : t("Les premiers produits arrivent bientôt.")}
          </p>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--brand-muted)]">
            {filtering
              ? t("Essaie un autre terme ou une autre catégorie.")
              : t("Les produits réellement publiés par les boutiques apparaîtront ici avec leurs photos et leurs prix.")}
          </p>
          {filtering && (
            <Link
              className="mt-4 inline-block rounded-full bg-brand-accent px-4 py-3 text-sm font-semibold text-white"
              href="/"
            >
              {t("Voir tous les produits")}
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
    </>
  );
}
