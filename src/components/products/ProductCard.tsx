import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/types/product";
import FavoriteButton from "@/components/products/FavoriteButton";
import ProductImageFallback from "@/components/products/ProductImageFallback";
import { safeProductImageUrl } from "@/lib/product-image";

function formatPrice(amount: number, currency: string): string {
  return `${amount.toLocaleString("fr-FR")} ${currency}`;
}

export default function ProductCard({ product, hideCategory = false }: { product: Product; hideCategory?: boolean }) {
  const imageUrl = safeProductImageUrl(product.images[0]);
  const ratingAverage = product.ratingAverage ?? null;
  const reviewCount = product.reviewCount ?? 0;
  const roundedRating = ratingAverage === null ? 0 : Math.round(ratingAverage);

  return (
    <article className="group flex min-w-0 flex-col text-[var(--brand-text)]">
      <div className="relative">
        <Link
          href={`/produit/${product.id}`}
          aria-label={`Voir le produit : ${product.name}, ${formatPrice(product.base_price, product.currency)}`}
          className="block rounded-[26px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)]"
        >
          <div className="relative aspect-square overflow-hidden rounded-[26px] bg-[var(--brand-surface)] ring-1 ring-black/5">
            {imageUrl ? (
              <Image
                src={imageUrl}
                alt={product.name}
                fill
                sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 19vw"
                className={`object-cover transition-transform duration-300 group-hover:scale-[1.04] ${product.stock_quantity <= 0 ? "opacity-60 grayscale-[0.4]" : ""}`}
              />
            ) : (
              <ProductImageFallback />
            )}
            {!hideCategory && product.categoryName && (
              <span className="absolute left-2 top-2 max-w-[68%] truncate rounded-full bg-white/90 px-2 py-1 text-[9px] font-semibold text-black shadow-sm backdrop-blur-sm">
                {product.categoryName}
              </span>
            )}
            {product.stock_quantity <= 0 && (
              <span className="absolute bottom-2 left-2 rounded-full bg-black/80 px-2 py-1 text-[9px] font-semibold text-white">
                Épuisé
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2.5 pb-2.5 pt-10">
              <p className="line-clamp-1 text-[10px] font-semibold leading-4 text-white drop-shadow-sm">
                {product.name}
              </p>
              <p className="mt-0.5 text-[12px] font-extrabold leading-tight text-white drop-shadow-sm">
                {formatPrice(product.base_price, product.currency)}
              </p>
            </div>
          </div>
        </Link>

        <div className="absolute right-2 top-2 z-10 rounded-full bg-white/90 p-0.5 shadow-sm backdrop-blur-sm">
          <FavoriteButton productId={product.id} />
        </div>
      </div>

      {(product.description || reviewCount > 0) && (
        <div className="mt-1.5 min-w-0 px-0.5">
          {product.description && (
            <p className="line-clamp-2 text-[10px] leading-[1.35] text-[var(--brand-muted)]">
              {product.description}
            </p>
          )}
          <div className={`flex min-h-4 items-center gap-1 ${product.description ? "mt-1" : ""}`}>
            <span className="text-[10px] leading-none tracking-[-0.08em] text-amber-500" aria-label={ratingAverage === null ? "Aucun avis" : `Note moyenne : ${ratingAverage.toFixed(1)} sur 5`}>
              {Array.from({ length: 5 }, (_, index) => index < roundedRating ? "★" : "☆").join("")}
            </span>
            <span className="text-[9px] font-medium leading-none text-[var(--brand-muted)]">
              {ratingAverage === null ? "Aucun avis" : `${ratingAverage.toFixed(1)} · ${reviewCount} avis`}
            </span>
          </div>
        </div>
      )}
    </article>
  );
}
