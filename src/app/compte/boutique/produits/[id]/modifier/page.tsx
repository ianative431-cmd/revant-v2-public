import AccountHeader from "@/components/account/AccountHeader";
import { notFound, redirect } from "next/navigation";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getShopByOwnerId } from "@/server/shops/shops";
import { getProductById } from "@/server/products/products";
import { getActiveCategories } from "@/server/catalog/categories";
import EditProductForm from "./EditProductForm";

export default async function ModifierProduitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const shop = await getShopByOwnerId(supabase, user.id);

  if (!shop) redirect("/boutiques/creer");

  const product = await getProductById(supabase, id);
  if (!product || product.shop_id !== shop.id) notFound();

  const [{ data: imageRows, error: imageError }, categories] = await Promise.all([
    supabase
      .from("product_images")
      .select("id, image_url, sort_order")
      .eq("product_id", product.id)
      .order("sort_order", { ascending: true }),
    getActiveCategories(supabase),
  ]);

  if (imageError) throw imageError;

  return (
    <main className="desk narrow">
      <AccountHeader title="Modifier l’annonce" back="/compte/boutique/produits" />
      <div className="desk-card">
        <p className="mb-6 text-sm text-[var(--brand-muted)]">
          Les changements sont enregistrés sur cette annonce uniquement.
        </p>
        <EditProductForm
          product={product}
          shopId={shop.id}
          initialImages={imageRows ?? []}
          categories={categories}
        />
      </div>
    </main>
  );
}
