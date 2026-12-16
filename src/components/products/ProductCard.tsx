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
              <span className="absolute left-2 top-2 max-w-[68%] truncate rounded-full bg-white/90 px-2 py-1 text-[11px] font-semibold text-black shadow-sm backdrop-blur-sm">
                {product.categoryName}
              </span>
            )}
            {product.stock_quantity <= 0 && (
              <span className="absolute bottom-2 left-2 rounded-full bg-black/80 px-2 py-1 text-[11px] font-semibold text-white">
                Épuisé
              </span>
            )}
          </div>
          <div className="px-1 pt-2">
            <p className="line-clamp-2 break-words text-sm font-semibold leading-5">{product.name}</p>
            <p className="mt-1 text-base font-extrabold">{formatPrice(product.base_price,product.currency)}</p>
            {ratingAverage!==null && <p className="text-xs text-brand-muted">★ {ratingAverage.toLocaleString("fr-FR",{maximumFractionDigits:1})} / 5 · {reviewCount} avis</p>}
          </div>
        </Link>

        <div className="absolute right-2 top-2 z-10 rounded-full bg-white/90 p-0.5 shadow-sm backdrop-blur-sm">
          <FavoriteButton productId={product.id} />
        </div>
      </div>
    </article>
  );
}
