import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/types/product";
import AddToCartButton from "@/components/products/AddToCartButton";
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
  const cartItem = {
    id: product.id,
    name: product.name,
    price: product.base_price,
    currency: product.currency,
    image: imageUrl,
    shopId: product.shop_id,
  };

  return (
    <article className="revant-card revant-product-card group relative min-w-0 overflow-hidden rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-text)] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-within:border-[var(--brand-accent)]">
      <Link
        href={`/produit/${product.id}`}
        aria-label={`Voir le produit : ${product.name}`}
        className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[var(--brand-accent)]"
      >
        <div className="revant-card-media relative aspect-[4/3] overflow-hidden bg-[var(--brand-bg)]">
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={product.name}
              fill
              sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 19vw"
              className="object-contain transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <ProductImageFallback />
          )}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/55 to-transparent" />
          <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-lg bg-black/85 px-2.5 py-1.5 text-[11px] font-extrabold leading-none text-[var(--brand-accent)] shadow-md sm:text-xs">
            {formatPrice(product.base_price, product.currency)}
          </span>
          {!hideCategory && product.categoryName && (
            <span className="absolute left-2 top-2 max-w-[75%] truncate rounded-full border border-white/50 bg-black/65 px-2 py-1 text-[9px] font-bold text-white backdrop-blur-sm">
              {product.categoryName}
            </span>
          )}
          {outOfStock && (
            <span className="absolute right-2 top-2 rounded-full bg-black/85 px-2 py-1 text-[9px] font-bold text-white">
              Épuisé
            </span>
          )}
        </div>
        <div className="px-2.5 pb-1 pt-2 sm:px-3">
          <p className="truncate text-xs font-bold leading-snug tracking-tight sm:text-sm">{product.name}</p>
        </div>
      </Link>

      <div className="flex items-center gap-2 px-2.5 pb-2.5 pt-1.5 sm:px-3 sm:pb-3">
        {outOfStock ? (
          <span className="block w-full rounded-full bg-[var(--brand-border)] py-2 text-center text-[9px] font-bold tracking-wide text-[var(--brand-muted)]">
            INDISPONIBLE
          </span>
        ) : hasSizeVariants ? (
          <Link
            href={`/produit/${product.id}`}
            className="block w-full rounded-full bg-[var(--brand-accent)] px-2 py-2.5 text-center text-[10px] font-extrabold text-white shadow-sm transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)]"
          >
            CHOISIR
          </Link>
        ) : (
          <>
            <AddToCartButton compact iconOnly item={cartItem} />
            <Link
              href={`/commande/visiteur?productId=${encodeURIComponent(product.id)}`}
              className="flex min-h-10 min-w-0 flex-1 items-center justify-center rounded-full bg-[var(--brand-accent)] px-2 text-center text-[10px] font-extrabold tracking-wide text-white shadow-sm transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] sm:text-[11px]"
            >
              ACHETER
            </Link>
          </>
        )}
      </div>
    </article>
  );
}
