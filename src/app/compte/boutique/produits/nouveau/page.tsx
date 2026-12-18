import { redirect } from "next/navigation";
import AccountHeader from "@/components/account/AccountHeader";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getShopByOwnerId } from "@/server/shops/shops";
import { getActiveCategories } from "@/server/catalog/categories";
import NewProductForm from "./NewProductForm";

export default async function NouveauProduitPage() {
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const shop = await getShopByOwnerId(supabase, user.id);

  if (!shop) {
    redirect("/boutiques/creer");
  }

  const categories = await getActiveCategories(supabase);

  return (
    <main className="desk narrow">
      <AccountHeader title="Nouvelle annonce" back="/compte/boutique/produits" />
      <div className="desk-card">
        <NewProductForm shopId={shop.id} shopStatus={shop.status} categories={categories} />
      </div>
    </main>
  );
}
