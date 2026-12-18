import { redirect } from "next/navigation";
import Link from "next/link";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getShopByOwnerId } from "@/server/shops/shops";
import { getProductsForShop } from "@/server/products/products";
import Inventory from "./Inventory";
import AccountHeader from "@/components/account/AccountHeader";
import { Plus } from "lucide-react";

export default async function MesProduitsPage({
  searchParams,
}: {
  searchParams: Promise<{ filtre?: string }>;
}) {
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const shop = await getShopByOwnerId(supabase, user.id);

  if (!shop) {
    redirect("/boutiques/creer");
  }

  const products = await getProductsForShop(supabase, shop.id);

  const { filtre } = await searchParams;
  return (
    <main className="desk">
      <AccountHeader title="Mes annonces" back="/compte/boutique">
        <Link
          className="desk-icon solid"
          aria-label="Ajouter une annonce"
          href="/compte/boutique/produits/nouveau"
        >
          <Plus />
        </Link>
      </AccountHeader>
      <Inventory key={filtre} initial={filtre} products={products} shopStatus={shop.status} />
    </main>
  );
}
