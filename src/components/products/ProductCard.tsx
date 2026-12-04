import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/types/product";
import AddToCartButton from "@/components/products/AddToCartButton";
import FavoriteButton from "@/components/products/FavoriteButton";
import ProductImageFallback from "@/components/products/ProductImageFallback";
import { safeProductImageUrl } from "@/lib/product-image";

function formatPrice(amount: number, currency: string): string {
  return `${amount.toLocaleString("fr-FR")} ${currency}`;
}

export default function ProductCard({ product, hideCategory = false }: { product: Product; hideCategory?: boolean }) {
  const imageUrl = safeProductImageUrl(product.images[0]);
  const hasSizeVariants = product.product_type === "clothing" && Object.keys(product.size_stock).length > 0;
  const availableSizeStock = Object.values(product.size_stock).reduce((sum, value) => sum + (Number.isFinite(value) ? Math.max(0, value) : 0), 0);
  const outOfStock = product.stock_quantity <= 0 || (hasSizeVariants && availableSizeStock <= 0);
  const lowStock = !outOfStock && !hasSizeVariants && product.stock_quantity <= 3;
  const cartItem = {
    id: product.id,
    name: product.name,
    price: product.base_price,
    currency: product.currency,
    image: imageUrl,
    shopId: product.shop_id,
  };

  return (
    <article className="group flex min-w-0 flex-col text-[var(--brand-text)]">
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
              className={`object-cover transition-transform duration-300 group-hover:scale-[1.04] ${outOfStock ? "opacity-60 grayscale-[0.4]" : ""}`}
            />
          ) : (
            <ProductImageFallback />
          )}
          {!hideCategory && product.categoryName && (
            <span className="absolute left-2.5 top-2.5 max-w-[72%] truncate rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold text-black shadow-sm backdrop-blur-sm">
              {product.categoryName}
            </span>
          )}
          {outOfStock && (
            <span className="absolute right-2.5 top-2.5 rounded-full bg-black px-2.5 py-1 text-[10px] font-semibold text-white">
              Épuisé
            </span>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-3 pt-12">
            <p className="line-clamp-1 text-[12px] font-semibold leading-4 text-white drop-shadow-sm">
              {product.name}
            </p>
            <p className="mt-0.5 text-[14px] font-extrabold leading-tight text-white drop-shadow-sm">
              {formatPrice(product.base_price, product.currency)}
            </p>
          </div>
        </div>
      </Link>

      <div className="mt-1.5 flex min-h-7 items-center justify-between gap-2 px-1">
        <span className="truncate text-[11px] font-medium text-[var(--brand-muted)]">
          {lowStock ? `Plus que ${product.stock_quantity} en stock` : ""}
        </span>
        <FavoriteButton productId={product.id} />
      </div>

      <div className="flex items-center justify-end gap-2 px-1">
        {outOfStock ? (
          <span className="inline-flex h-8 shrink-0 items-center rounded-lg bg-[var(--brand-surface-soft)] px-3 text-[10px] font-semibold text-[var(--brand-muted)]">
            Indisponible
          </span>
        ) : hasSizeVariants ? (
          <Link
            href={`/produit/${product.id}`}
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-text)] px-3 text-[10px] font-semibold text-[var(--brand-bg)] transition hover:opacity-90 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)]"
          >
            Choisir
          </Link>
        ) : (
          <AddToCartButton tone="solid" size="tile" label="Ajouter" addedLabel="Ajouté ✓" item={cartItem} />
        )}
      </div>
    </article>
  );
}
