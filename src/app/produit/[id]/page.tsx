import {blockProductSeller} from "@/server/messages/block-actions";
import { Translated } from "@/components/region/RegionalProvider";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { rankContextualProducts } from "@/lib/nexus-commerce.mjs";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/server/auth/session";
import { getActiveProducts, getProductDetails } from "@/server/products/products";
import type { Product } from "@/types/product";
import { getPublishedProductReviews } from "@/server/products/reviews";
import ProductDetailReference from "@/components/products/ProductDetailReference";
import ProductCard from "@/components/products/ProductCard";
import ProductReviews from "@/components/products/ProductReviews";
import InfiniteProductFeed from "@/components/products/InfiniteProductFeed";
import SiteHeader from "@/components/layout/SiteHeader";
import BottomNav from "@/components/layout/BottomNav";
import ReportContentButton from "@/components/reports/ReportContentButton";
import { startConversationAboutProduct } from "@/app/messages/actions";

type Props = { params: Promise<{ id: string }> };

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const [details, currentUser] = await Promise.all([getProductDetails(supabase, id), getCurrentUser()]);
  if (!details || details.product.status !== "active") notFound();
  const { product, shop } = details;
  const reviews = getPublishedProductReviews(supabase, product.id, 0, 10).catch(() => null);

  const isOwner = !!currentUser && !!shop && shop.owner_id === currentUser.id;
  const hasSizeVariants = product.product_type === "clothing" && Object.keys(product.size_stock).length > 0;
  const availableSizeStock = Object.values(product.size_stock).reduce(
    (sum, value) => sum + (Number.isFinite(value) ? Math.max(0, value) : 0),
    0,
  );
  const outOfStock = product.stock_quantity <= 0 || (hasSizeVariants && availableSizeStock <= 0);

  const reportTargets =
    !isOwner && currentUser
      ? [
          { type: "product" as const, id: product.id, label: "Ce produit" },
          ...(shop
            ? [
                { type: "shop" as const, id: product.shop_id, label: `La boutique ${shop.name}` },
                { type: "user" as const, id: shop.owner_id, label: "Le compte vendeur" },
              ]
            : []),
        ]
      : [];

  return (
    <div className="min-h-screen bg-[var(--brand-bg)] pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] text-[var(--brand-text)]">
      <div className="mx-auto w-full max-w-[560px]">
        <div className="relative">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[70]">
            <SiteHeader />
          </div>
          <ProductDetailReference
            product={{
              id: product.id,
              name: product.name,
              description: product.description,
              categoryName: product.categoryName,
              price: product.base_price,
              currency: product.currency,
              stockQuantity: product.stock_quantity,
              perfumeVolumeMl: product.product_type === "perfume" ? product.perfume_volume_ml : null,
              shopId: product.shop_id,
              shopName: shop?.name ?? null,
            }}
            images={product.images}
            sizeStock={hasSizeVariants ? product.size_stock : {}}
            outOfStock={outOfStock}
            isOwner={isOwner}
          />
        </div>

        <div className="px-4">
          {shop && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[var(--brand-surface)] px-4 py-3 shadow-sm">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--brand-muted)]">
                  <Translated>Vendu par</Translated>
                </p>
                <p className="mt-0.5 truncate text-sm font-extrabold">{shop.name}</p>
              </div>
              <Link
                prefetch={false}
                href={`/shop/${shop.slug}`}
                className="shrink-0 rounded-full border border-[var(--brand-border)] px-4 py-2 text-xs font-bold transition hover:border-[var(--brand-text)]"
              >
                <Translated>Voir la boutique</Translated>
              </Link>
            </div>
          )}

          {!isOwner && shop && (
            <form action={startConversationAboutProduct} className="mt-3">
              <input type="hidden" name="productId" value={product.id} />
              <button
                type="submit"
                className="w-full rounded-full border border-[var(--brand-text)] px-5 py-3.5 text-sm font-bold transition hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)]"
              >
                <Translated>Poser une question au vendeur</Translated>
              </button>
            </form>
          )}

          {reportTargets.length > 0 && <div id="signaler" className="scroll-mt-24">
            <ReportContentButton targets={reportTargets} />
            {shop&&<details data-inline-section="" className="my-2 rounded-xl border border-brand-border p-3 text-sm">
              <summary className="cursor-pointer font-semibold">Bloquer ce vendeur</summary>
              <p className="my-3">Ses articles ne seront plus proposés dans ton fil. Les messages entre vos deux comptes seront bloqués. Tu peux annuler ce choix depuis Mon compte.</p>
              <form action={blockProductSeller}><input type="hidden" name="productId" value={product.id}/><button className="min-h-11 rounded-xl bg-red-700 px-4 font-semibold text-white">Confirmer le blocage</button></form>
            </details>}
          </div>}

          {!currentUser&&<Link href="/assistance" id="signaler" className="block p-3 text-center text-sm underline">Signaler ou demander de l’aide</Link>}
          <p className="mt-4 text-center text-[11px] leading-relaxed text-[var(--brand-muted)]">
            <Translated>Aucun compte n’est nécessaire pour passer commande.</Translated>
          </p>

          <Suspense fallback={null}>
            <Reviews id={product.id} reviews={reviews} />
          </Suspense>
        </div>
      </div>

      <Suspense fallback={null}>
        <Recommendations product={product} supabase={supabase} />
      </Suspense>
      <BottomNav />
    </div>
  );
}

// Les suggestions n’empêchent jamais de consulter ou d’ajouter le produit principal.
async function Recommendations({
  product,
  supabase,
}: {
  product: Product;
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
}) {
  const relatedProducts = product.category_id
    ? await getActiveProducts(supabase, {
        categoryId: product.category_id,
        limit: 8,
        inStockOnly: true,
        excludeIds: [product.id],
      }).catch(() => [])
    : [];
  const excludedRecommendationIds = [product.id, ...relatedProducts.map((item) => item.id)];
  const discoveryProducts = await getActiveProducts(supabase, {
    limit: 24,
    inStockOnly: true,
    excludeIds: excludedRecommendationIds,
  }).catch(() => []);

  return (
    <div className="mx-auto w-full max-w-5xl px-4">
      {relatedProducts.length > 0 && (
        <section aria-labelledby="related-products-title" className="mt-9">
          <h2 id="related-products-title" className="mb-3 text-lg font-bold tracking-tight">
            <Translated>Vous aimerez aussi</Translated>
          </h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {rankContextualProducts(relatedProducts).map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      {discoveryProducts.length > 0 && (
        <section aria-labelledby="discover-products-title" className="mt-9">
          <h2 id="discover-products-title" className="mb-3 text-lg font-bold tracking-tight">
            <Translated>À découvrir sur Revant</Translated>
          </h2>
          <InfiniteProductFeed
            initialProducts={rankContextualProducts(discoveryProducts)}
            category=""
            search=""
            excludeIds={excludedRecommendationIds}
            inStockOnly
          />
        </section>
      )}
    </div>
  );
}

async function Reviews({
  id,
  reviews,
}: {
  id: string;
  reviews: Promise<Awaited<ReturnType<typeof getPublishedProductReviews>> | null>;
}) {
  const data = await reviews;
  if (!data) return <p className="my-4 text-sm text-brand-muted">Avis temporairement indisponibles.</p>;
  return <ProductReviews productId={id} initialReviews={data.reviews} totalReviews={data.total} />;
}
