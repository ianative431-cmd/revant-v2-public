"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bookmark } from "lucide-react";
import FavoriteButton, { useFavoriteIds } from "@/components/products/FavoriteButton";
import ProductCard from "@/components/products/ProductCard";
import type { Product } from "@/types/product";

export default function FavoriteProducts() {
  const { t } = useRegion();
  const ids = useFavoriteIds();
  const [lookup, setLookup] = useState<Record<string, Product | null>>({});
  const [error, setError] = useState(false);
  const pending = ids
    ?.filter((id) => !(id in lookup))
    .slice(-24)
    .join(",");
  useEffect(() => {
    if (!pending || error) return;
    const controller = new AbortController();
    async function load(batch: string) {
      const res = await fetch("/api/products/feed?ids=" + encodeURIComponent(batch), {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) throw new Error();
      const { products }: { products: Product[] } = await res.json();
      const byId = new Map(products.map((p) => [p.id, p]));
      if (!controller.signal.aborted)
        setLookup((prev) => ({
          ...prev,
          ...Object.fromEntries(batch.split(",").map((id) => [id, byId.get(id) ?? null])),
        }));
    }
    void load(pending).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [pending, error]);

  if (!ids) return <p role="status">{t("Chargement des favoris…")}</p>;
  if (!ids.length)
    return (
      <section className="market-empty">
        <Bookmark aria-hidden size={32} />
        <h2>{t("Aucun favori pour le moment")}</h2>
        <p>{t("Touche le cœur d’un article pour le retrouver ici.")}</p>
        <Link className="market-cta" href="/">
          {t("Découvrir les articles")}
        </Link>
      </section>
    );
  return (
    <>
      <div className="revant-product-feed-grid grid w-full min-w-0 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {ids
          .slice()
          .reverse()
          .map((id) => {
            const product = lookup[id];
            if (product === undefined) return null;
            return product ? (
              <ProductCard key={id} product={product} />
            ) : (
              <article className="flex items-center justify-between gap-2 text-sm" key={id}>
                {t("Article indisponible")}
                <FavoriteButton productId={id} variant="square" />
              </article>
            );
          })}
      </div>
      {pending &&
        (error ? (
          <button className="market-cta" onClick={() => setError(false)}>
            {t("Réessayer")}
          </button>
        ) : (
          <p role="status">{t("Chargement des articles…")}</p>
        ))}
    </>
  );
}
