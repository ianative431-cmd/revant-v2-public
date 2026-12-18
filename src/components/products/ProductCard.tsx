"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import { useOpenProduct } from "./ProductTransition";
import { useEffect, useRef } from "react";
import PendingIndicator from "@/components/layout/PendingIndicator";
import { remember, rememberPhoto } from "@/components/pwa/catalogue";
import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/types/product";
import FavoriteButton from "@/components/products/FavoriteButton";
import ProductImageFallback from "@/components/products/ProductImageFallback";
import { safeProductImageUrl } from "@/lib/product-image";

export default function ProductCard({
  product,
  hideCategory = false,
  eager = false,
}: {
  product: Product;
  hideCategory?: boolean;
  eager?: boolean;
}) {
  const { t, money, locale } = useRegion();
  const open = useOpenProduct();
  const photo = useRef<HTMLImageElement>(null);
  const imageUrl = safeProductImageUrl(product.images[0]);
  const ratingAverage = product.ratingAverage ?? null;
  const reviewCount = product.reviewCount ?? 0;
  useEffect(() => {
    if (product.status !== "active") return;
    remember(
      {
        ...product,
        price: product.base_price,
        shopId: product.shop_id,
        stockQuantity: product.stock_quantity,
      },
      imageUrl,
      product.product_type === "clothing" ? product.size_stock : {},
      ratingAverage,
      reviewCount,
    );
  }, [product, imageUrl, ratingAverage, reviewCount]);
  const roundedRating = ratingAverage === null ? 0 : Math.round(ratingAverage);
  const rating = ratingAverage?.toLocaleString(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const reviews = rating === undefined ? t("Aucun avis") : `${rating} ${t("sur 5")}, ${reviewCount} ${t("avis")}`;

  return (
    <article className="market-product group flex min-w-0 flex-col text-[var(--brand-text)]">
      <div className="relative">
        <Link
          prefetch={false}
          onNavigate={(event) => {
            if (!open || !navigator.onLine || product.status !== "active") return;
            event.preventDefault();
            open({ product, thumbnail: photo.current?.currentSrc ?? "" });
          }}
          href={`/produit/${product.id}`}
          aria-label={`${t("Voir")} ${product.name}, ${money(product.base_price, product.currency)}${product.stock_quantity <= 0 ? ", " + t("Épuisé") : ""}, ${reviews}`}
          className="block rounded-[26px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)]"
        >
          <div className="relative aspect-square overflow-hidden rounded-[26px] bg-[var(--brand-surface)] ring-1 ring-black/5">
            {imageUrl ? (
              <Image
                ref={photo}
                src={imageUrl}
                loading={eager ? "eager" : "lazy"}
                onLoad={(event) => rememberPhoto(product.id, imageUrl, event.currentTarget)}
                alt={product.name}
                fill
                sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 225px"
                className={`object-cover transition-transform duration-300 group-hover:scale-[1.04] ${product.stock_quantity <= 0 ? "opacity-60 grayscale-[0.4]" : ""}`}
              />
            ) : (
              <ProductImageFallback />
            )}
            {!hideCategory && product.categoryName && (
              <span className="product-category absolute left-2 top-2 z-10 max-w-[calc(100%-3.5rem)] truncate rounded-full px-2 py-1 text-[10px] font-semibold">
                {t(product.categoryName)}
              </span>
            )}
            {product.stock_quantity <= 0 && (
              <span className="absolute left-2 top-10 z-10 rounded-full bg-black/85 px-2 py-1 text-[10px] font-semibold text-white">
                {t("Épuisé")}
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/95 via-black/60 to-transparent px-2.5 pb-2.5 pt-12 text-white">
              <div className="mb-1 flex items-center gap-1">
                <span aria-hidden className="product-stars text-[11px] leading-none tracking-[-0.08em]">
                  {Array.from({ length: 5 }, (_, index) => (index < roundedRating ? "★" : "☆")).join("")}
                </span>
                <span className="text-[10px] font-medium leading-none text-white/90">
                  {rating === undefined ? "0 " + t("avis") : `${rating} · ${reviewCount} ${t("avis")}`}
                </span>
              </div>
              <p className="truncate text-[11px] font-semibold leading-4 text-white drop-shadow-sm">
                {product.name}
              </p>
              <p className="mt-0.5 text-[12px] font-extrabold leading-tight text-white drop-shadow-sm">
                {money(product.base_price, product.currency)}
              </p>
            </div>
          </div>
          <PendingIndicator />
        </Link>

        <div className="absolute right-0.5 top-0.5 z-10">
          <FavoriteButton productId={product.id} />
        </div>
      </div>
    </article>
  );
}
