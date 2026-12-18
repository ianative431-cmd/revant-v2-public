"use client";
import { useRegion, Price } from "@/components/region/RegionalProvider";

import Image from "next/image";
import Link from "next/link";
import { ProductChoiceContext } from "./ProductChoice";
import { useContext, useEffect, useState } from "react";
import { remember, rememberPhoto } from "@/components/pwa/catalogue";
import AddToCartButton from "@/components/products/AddToCartButton";
import FavoriteButton from "@/components/products/FavoriteButton";
import { safeProductImageUrl } from "@/lib/product-image";

type DetailProduct = {
  id: string;
  name: string;
  description: string | null;
  categoryName: string | null;
  price: number;
  currency: string;
  stockQuantity: number;
  perfumeVolumeMl: number | null;
  shopId: string;
  shopName: string | null;
};

/**
 * Fiche produit calquée sur la maquette de référence : grande photo avec
 * miniatures, feuille blanche arrondie (nom, prix, quantité, tailles,
 * description) et barre d'achat « Ajouter au panier » + favori.
 * La logique de stock, de tailles et de quantité est identique à l'ancienne
 * fiche (ProductPurchaseOptions).
 */
export default function ProductDetailReference({
  product,
  images,
  sizeStock,
  outOfStock,
  isOwner,
  preview = false,
}: {
  product: DetailProduct;
  images: string[];
  sizeStock: Record<string, number>;
  outOfStock: boolean;
  isOwner: boolean;
  preview?: boolean;
}) {
  const { t } = useRegion();
  const safeImages = images
    .map((image) => safeProductImageUrl(image))
    .filter((image): image is string => image !== null);
  const transfer = useContext(ProductChoiceContext);
  const initial = transfer?.choice?.id === product.id ? transfer.choice : null;
  const [choice, setChoice] = useState(() => ({
    id: product.id,
    index: initial?.index ?? 0,
    size: initial && sizeStock[initial.size] > 0 ? initial.size : "",
    quantity: initial?.quantity ?? 1,
    thumbnail: initial?.thumbnail ?? "",
  }));
  const { index: activeIndex, size: selectedSize, quantity } = choice;
  function select(changes: Partial<Pick<typeof choice, "index" | "size" | "quantity">>) {
    const next = { ...choice, ...changes };
    setChoice(next);
    if (preview) transfer?.setChoice(next);
  }
  useEffect(() => {
    if (!preview && initial) transfer?.setChoice(null);
  }, [preview, initial, transfer]);

  const selectedIndex = safeImages.length > 0 ? activeIndex % safeImages.length : 0;
  const activeImage = safeImages[selectedIndex] ?? null;

  const cover = safeImages[0] ?? null;
  useEffect(() => {
    if (!preview) remember(product, cover, sizeStock);
  }, [preview, product, cover, sizeStock]);

  const sizes = Object.entries(sizeStock).sort(([a], [b]) => a.localeCompare(b, "fr"));
  const requiresSize = sizes.length > 0;
  const selectedStock = selectedSize ? Number(sizeStock[selectedSize] ?? 0) : 0;
  const availableStock = requiresSize
    ? Math.min(selectedStock, product.stockQuantity)
    : product.stockQuantity;
  const maxQuantity = Math.min(99, availableStock);
  const canOrder = !outOfStock && availableStock > 0;
  const safeQuantity = Math.min(quantity, Math.max(1, maxQuantity));
  const variantQuery =
    requiresSize && selectedSize ? `&variantLabel=${encodeURIComponent(selectedSize)}` : "";
  const checkoutHref = `/commande/visiteur?productId=${encodeURIComponent(product.id)}&quantity=${safeQuantity}${variantQuery}`;
  const showPurchase = !isOwner && !outOfStock;
  const subtitle = [product.categoryName ? t(product.categoryName) : null, product.perfumeVolumeMl ? `${product.perfumeVolumeMl} ml` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <div>
      {/* Photo + miniatures */}
      <section aria-label={t("Photos du produit")} className="relative">
        <div className="relative aspect-square w-full overflow-hidden bg-[var(--brand-surface-soft)]">
          {selectedIndex === 0 && choice.thumbnail && activeImage && (
            <Image unoptimized alt="" aria-hidden src={choice.thumbnail} fill className="object-cover" />
          )}
          {activeImage ? (
            <Image
              src={activeImage}
              onLoad={(event) => {
                if (!preview && activeImage === cover)
                  rememberPhoto(product.id, activeImage, event.currentTarget);
              }}
              alt={`${product.name} — photo ${selectedIndex + 1}`}
              fill
              priority
              sizes="(max-width: 560px) 100vw, 560px"
              className={`object-cover ${outOfStock ? "opacity-70 grayscale-[0.4]" : ""}`}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-[var(--brand-muted)]">
              Aucune photo
            </div>
          )}
        </div>

        {safeImages.length > 1 && (
          <div
            aria-label={t("Autres photos du produit")}
            className="product-thumbnails absolute inset-x-4 bottom-10 z-10 flex gap-2 overflow-x-auto rounded-2xl bg-white/30 p-1.5 [scrollbar-width:none]"
          >
            {safeImages.map((image, index) => (
              <button
                key={`${image}-${index}`}
                type="button"
                onClick={() => select({ index })}
                aria-label={`${t("Afficher la photo")} ${index + 1}`}
                aria-pressed={selectedIndex === index}
                className={`relative h-14 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition ${selectedIndex === index ? "border-white" : "border-transparent opacity-80 hover:opacity-100"}`}
              >
                <Image src={image} alt="" fill sizes="64px" className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Feuille blanche */}
      <section className="relative -mt-7 rounded-t-[32px] bg-[var(--brand-surface)] px-5 pb-6 pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[17px] font-bold leading-snug [overflow-wrap:anywhere]">{product.name}</h1>
            {subtitle && <p className="mt-1 text-xs text-[var(--brand-muted)]">{subtitle}</p>}
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[17px] font-extrabold leading-snug">
              <Price amount={product.price} currency={product.currency} />
            </p>
            {showPurchase && (
              <div className="mt-1.5 flex items-center justify-end gap-2 text-[var(--brand-muted)]">
                <button
                  type="button"
                  aria-label={t("Diminuer la quantité")}
                  disabled={safeQuantity <= 1}
                  onClick={() => select({ quantity: Math.max(1, safeQuantity - 1) })}
                  className="relative grid h-7 w-7 place-items-center rounded-full border border-[var(--brand-border)] text-sm after:absolute after:-inset-2 disabled:opacity-40"
                >
                  −
                </button>
                <span
                  className="min-w-4 text-center text-xs font-semibold text-[var(--brand-text)]"
                  aria-live="polite"
                >
                  {safeQuantity}
                </span>
                <button
                  type="button"
                  aria-label={t("Augmenter la quantité")}
                  disabled={!canOrder || safeQuantity >= maxQuantity}
                  onClick={() => select({ quantity: Math.min(maxQuantity, safeQuantity + 1) })}
                  className="relative grid h-7 w-7 place-items-center rounded-full border border-[var(--brand-border)] text-sm after:absolute after:-inset-2 disabled:opacity-40"
                >
                  +
                </button>
              </div>
            )}
          </div>
        </div>

        {requiresSize && (
          <fieldset className="mt-4">
            <legend className="text-sm font-semibold">{t("Choisir une taille")}</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {sizes.map(([size, available]) => {
                const inStock = Number.isSafeInteger(available) && available > 0;
                const selected = selectedSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    disabled={!inStock}
                    aria-pressed={selected}
                    onClick={() => {
                      select({ size, quantity: 1 });
                    }}
                    className={`min-w-14 rounded-lg border px-3 py-2 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:line-through disabled:opacity-35 ${selected ? "border-[var(--brand-text)] bg-[var(--brand-text)] text-[var(--brand-bg)]" : "border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-muted)] hover:border-[var(--brand-text)] hover:text-[var(--brand-text)]"}`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[var(--brand-muted)]">
              {selectedSize
                ? `${availableStock} ${availableStock === 1 ? t("exemplaire disponible") : t("exemplaires disponibles")} ${t("en taille")} ${selectedSize}`
                : t("Sélectionne une taille disponible avant de commander.")}
            </p>
          </fieldset>
        )}

        {product.description && (
          <div className="mt-4">
            <h2 className="text-sm font-semibold">{t("Description")}</h2>
            <p className="mt-2 whitespace-pre-line text-[13px] leading-6 text-[var(--brand-muted)]">
              {product.description}
            </p>
          </div>
        )}

        {showPurchase && (
          <p className="mt-4 text-sm text-brand-muted">
            {t("Livraison en supplément éventuel. La boutique confirme les frais avant règlement.")}
          </p>
        )}
        <div className="mt-4">
          {preview ? (
            <div className="flex items-center gap-3">
              <p
                className="flex h-14 flex-1 items-center justify-center rounded-2xl bg-[var(--brand-surface-soft)] text-sm font-semibold"
                role="status"
              >
                {t("Vérification du stock…")}
              </p>
              <FavoriteButton productId={product.id} variant="square" />
            </div>
          ) : isOwner ? (
            <p className="rounded-2xl bg-[var(--brand-surface-soft)] p-4 text-sm leading-relaxed">
              {t("C’est ton annonce. Tu ne peux pas acheter ton propre produit.")}
            </p>
          ) : outOfStock ? (
            <p className="rounded-2xl bg-[var(--brand-surface-soft)] p-4 text-sm leading-relaxed">
              {t("Ce produit est actuellement épuisé. Consulte la boutique pour découvrir les autres articles.")}
            </p>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <AddToCartButton
                    tone="solid"
                    size="block"
                    label={t("Ajouter au panier")}
                    addedLabel={t("Ajouté au panier ✓")}
                    disabled={!canOrder}
                    item={{
                      id: product.id,
                      name: product.name,
                      price: product.price,
                      currency: product.currency,
                      image: safeImages[0] ?? null,
                      shopId: product.shopId,
                      shopName: product.shopName,
                      variantLabel: requiresSize ? selectedSize : null,
                      quantity: safeQuantity,
                      limit: maxQuantity,
                    }}
                  />
                </div>
                <FavoriteButton productId={product.id} variant="square" />
              </div>
              {canOrder ? (
                <Link
                  prefetch={false}
                  href={checkoutHref}
                  className="mt-4 block text-center text-sm font-semibold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)]"
                >
                  {t("Commander sans créer de compte")}
                </Link>
              ) : (
                <p role="status" className="mt-4 text-center text-xs font-semibold text-[var(--brand-muted)]">
                  {t("Choisis une taille disponible pour continuer.")}
                </p>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
