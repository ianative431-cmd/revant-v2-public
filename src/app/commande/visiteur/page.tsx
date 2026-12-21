import { isCheckoutProductId } from "@/lib/checkout-route.mjs";
import GuestSubmit from "../GuestSubmit";
import NigerLocation from "@/components/region/NigerLocation";
import { Price } from "@/components/region/RegionalProvider";
import { getTranslator } from "@/server/region";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getProductById } from "@/server/products/products";
import { createGuestOrder } from "@/server/orders/guest-actions";
import Unavailable from "../Unavailable";

type Props = {
  searchParams: Promise<{ productId?: string; quantity?: string; variantLabel?: string; erreur?: string }>;
};

export default async function GuestCheckoutPage({ searchParams }: Props) {
  const { t, prefix } = await getTranslator();
  const { productId, quantity: rawQuantity, variantLabel: rawVariantLabel, erreur } = await searchParams;
  if (!productId || !isCheckoutProductId(productId)) return <Unavailable />;
  const supabase = await createSupabaseServerClient();
  const product = await getProductById(supabase, productId);
  if (!product || product.status !== "active") return <Unavailable />;
  const quantity = rawQuantity === undefined ? 1 : Number(rawQuantity);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) return <Unavailable />;
  const variantLabel = typeof rawVariantLabel === "string" ? rawVariantLabel.trim() || null : null;
  const requiresVariant = product.product_type === "clothing" && Object.keys(product.size_stock).length > 0;
  const variantStock = variantLabel ? product.size_stock[variantLabel] : undefined;
  const variantUnavailable = requiresVariant
    ? !variantLabel || !Number.isSafeInteger(variantStock) || Number(variantStock) < quantity
    : variantLabel !== null;
  const stockUnavailable =
    quantity > product.stock_quantity || erreur === "stock" || erreur === "variant" || variantUnavailable;
  const idempotencyKey = randomUUID();
  const subtotal = product.base_price * quantity;

  return (
    <main className="revant-checkout-page min-h-screen bg-brand-bg px-4 py-8 text-brand-text">
      <div className="revant-checkout-layout mx-auto max-w-4xl">
        <Link href={`/produit/${product.id}`} className="text-sm text-brand-muted">
          {t("← Retour au produit")}
        </Link>
        <div className="revant-checkout-panel mt-5 rounded-2xl border border-brand-border bg-brand-surface p-5 shadow-sm sm:p-8">
          <p className="text-xs font-bold tracking-widest text-brand-muted">{t("COMMANDE INVITÉ")}</p>
          <h1 className="mt-2 text-2xl font-black">{t("Commander sans compte")}</h1>
          <p className="mt-2 text-sm text-brand-muted">
            {t(
              "Remplis tes coordonnées de livraison. Aucun mot de passe ni inscription ne sont nécessaires.",
            )}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl border border-brand-border bg-brand-bg p-4">
            <div className="min-w-0 flex-[1_1_145px]">
              <p className="break-words text-base font-bold">{product.name}</p>
              <p className="mt-1 text-xs text-brand-muted">
                {t("Quantité")} · {quantity} ×{" "}
                <Price checkout amount={product.base_price} currency={product.currency} />
              </p>
              {variantLabel && (
                <p className="mt-1 text-xs font-semibold text-brand-text">
                  {t("Taille")} · {variantLabel}
                </p>
              )}
            </div>
            <div className="shrink-0 text-right">
              <p className="text-xs text-brand-muted">{t("Sous-total hors livraison")}</p>
              <p className="text-lg font-black">
                <Price checkout amount={subtotal} currency={product.currency} />
              </p>
            </div>
          </div>
          {variantUnavailable && (
            <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {t(
                "La taille choisie est absente ou n’est plus disponible dans cette quantité. Retourne à la fiche produit pour choisir une taille disponible.",
              )}
            </p>
          )}
          {!variantUnavailable && stockUnavailable && erreur !== "variant" && (
            <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {t("Stock disponible pour")} {product.name} : {product.stock_quantity}.{" "}
              <Link className="underline" href={`/produit/${product.id}`}>
                {t("Modifier la quantité")}
              </Link>
            </p>
          )}
          {erreur && erreur !== "stock" && !variantUnavailable && (
            <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {erreur === "validation"
                ? t("Vérifie les informations saisies.")
                : erreur === "variant"
                  ? t("La taille choisie n’est plus disponible. Sélectionne une autre taille.")
                  : t("La commande n’a pas pu être créée. Vérifie les informations et réessaie.")}
            </p>
          )}
          <p className="mt-4 text-sm text-brand-muted">
            {t(
              "Livraison à confirmer par la boutique. Attends son retour avec les frais et le total avant de payer.",
            )}
          </p>
          <div
            role="note"
            className="mt-5 rounded-xl border border-brand-border bg-brand-bg p-4 text-xs leading-relaxed text-brand-muted"
          >
            <strong className="text-brand-text">{t("Paiement en ligne indisponible pour le moment.")}</strong>{" "}
            {t(
              "La commande sera envoyée au vendeur et restera en attente de confirmation. Revant n’encaisse aucun paiement à cette étape : attends les instructions de la boutique avant tout règlement.",
            )}
          </div>
          <form action={createGuestOrder} className="revant-checkout-form mt-6 grid gap-4">
            <input type="hidden" name="productId" value={product.id} />
            <input type="hidden" name="quantity" value={quantity} />
            <input type="hidden" name="variantLabel" value={variantLabel ?? ""} />
            <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
            <div>
              <label htmlFor="guest-name" className="mb-1 block text-xs font-semibold">
                {t("Nom complet")}
              </label>
              <input
                id="guest-name"
                name="name"
                required
                minLength={2}
                maxLength={100}
                autoComplete="name"
                className="w-full rounded-xl border border-brand-border bg-brand-bg px-4 py-3 text-base text-brand-text outline-none placeholder:text-brand-muted focus:border-brand-accent"
                placeholder={t("Ton nom complet")}
              />
            </div>
            <div>
              <label htmlFor="guest-phone" className="mb-1 block text-xs font-semibold">
                {t("Téléphone")}
              </label>
              <input
                id="guest-phone"
                name="phone"
                required
                minLength={8}
                maxLength={24}
                autoComplete="tel"
                inputMode="tel"
                className="w-full rounded-xl border border-brand-border bg-brand-bg px-4 py-3 text-base text-brand-text outline-none placeholder:text-brand-muted focus:border-brand-accent"
                placeholder={prefix}
              />
            </div>
            <NigerLocation checkoutId="guest-city" />
            <div>
              <label htmlFor="guest-address" className="mb-1 block text-xs font-semibold">
                {t("Adresse ou point de repère")}
              </label>
              <textarea
                id="guest-address"
                name="address"
                required
                minLength={5}
                maxLength={300}
                autoComplete="street-address"
                rows={3}
                className="w-full resize-y rounded-xl border border-brand-border bg-brand-bg px-4 py-3 text-base text-brand-text outline-none placeholder:text-brand-muted focus:border-brand-accent"
                placeholder={t("Quartier, rue, repère proche...")}
              />
            </div>
            <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
              <label htmlFor="guest-website">{t("Ne pas remplir")}</label>
              <input id="guest-website" name="website" tabIndex={-1} autoComplete="off" />
            </div>
            <GuestSubmit disabled={stockUnavailable} label={t("Envoyer la demande de commande")} />
            <p className="text-center text-xs text-brand-muted">
              {t("Le montant est recalculé côté serveur avant l’envoi de la demande.")}
            </p>
          </form>
        </div>
      </div>
    </main>
  );
}
