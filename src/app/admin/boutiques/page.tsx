import { getAllShopsForAdmin } from "@/server/admin/shops-admin";
import { getShopTypeLabel } from "@/content/shops/shop-type-labels";
import { getShopStatusLabel } from "@/lib/shop-status.mjs";
import ShopStatusToggle from "./ShopStatusToggle";
import { hasPermission, requirePermission } from "@/server/auth/roles";
import Activity from "../_components/Activity";
import MarketplaceLink from "../_components/MarketplaceLink";

export default async function AdminBoutiquesPage() {
  await requirePermission("shops.view");
  const [shops, canManageShops, canViewProducts] = await Promise.all([
    getAllShopsForAdmin(),
    hasPermission("shops.manage"),
    hasPermission("products.view"),
  ]);

  return (
    <Activity
      title="Boutiques"
      description="Retrouve une boutique par nom ou par type et vérifie son statut de publication."
      shortcut={canViewProducts ? { href: "/admin/produits", label: "Voir les produits" } : undefined}
      metrics={[
        { label: "Boutiques chargées", value: shops.length, icon: "shops" },
        { label: "En ligne", value: shops.filter(s => s.status === "active").length, icon: "active" },
        { label: "À valider", value: shops.filter(s => s.status === "pending").length, icon: "pending" },
      ]}
      empty={{
        title: "Aucune boutique enregistrée",
        description: "Dès qu’un vendeur crée sa boutique, sa fiche et son statut de publication apparaissent ici.",
      }}
      searchLabel="Nom ou type de boutique"
      filterLabel="Tous les statuts"
      entries={shops.map(shop => ({
        id: shop.id,
        group: getShopStatusLabel(shop.status),
        search: shop.name + " " + getShopTypeLabel(shop),
        content: (
          <>
            <div>
              <h2 className="font-semibold">{shop.name}</h2>
              <p className="mt-1 text-sm">
                {getShopTypeLabel(shop)} · {getShopStatusLabel(shop.status)} · {new Date(shop.created_at).toLocaleDateString("fr-FR")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {shop.status === "active" && <MarketplaceLink type="shop" reference={shop.slug} />}
              {canManageShops && <ShopStatusToggle shopId={shop.id} status={shop.status} />}
            </div>
          </>
        ),
      }))}
    />
  );
}
