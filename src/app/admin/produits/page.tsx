import { getAllProductsForAdmin } from "@/server/admin/products-admin";
import DeleteProductButton from "./DeleteProductButton";
import ProductModerationActions from "./ProductModerationActions";
import { hasPermission, requirePermission } from "@/server/auth/roles";
import { getShopStatusLabel } from "@/lib/shop-status.mjs";
import Activity from "../_components/Activity";
import MarketplaceLink from "../_components/MarketplaceLink";

const labels = {
  draft: "Brouillon", pending: "En attente", active: "Actif", rejected: "Refusé", archived: "Archivé",
};

export default async function AdminProduitsPage() {
  await requirePermission("products.view");
  const [products, canManageProducts, canViewShops] = await Promise.all([
    getAllProductsForAdmin(),
    hasPermission("products.manage"),
    hasPermission("shops.view"),
  ]);

  return (
    <Activity
      title="Produits"
      description="Suivi des 200 annonces les plus récentes, toutes boutiques confondues."
      shortcut={canViewShops ? { href: "/admin/boutiques", label: "Voir les boutiques" } : undefined}
      metrics={[
        { label: "Annonces chargées", value: products.length, icon: "products" },
        { label: "Produits actifs", value: products.filter(p => p.status === "active").length, icon: "active" },
        { label: "À examiner", value: products.filter(p => p.status === "pending").length, icon: "pending" },
      ]}
      empty={{
        title: "Aucune annonce enregistrée",
        description: "Les fiches des vendeurs apparaîtront ici dès leur création. Tu pourras suivre la publication de chaque produit et vérifier sa boutique.",
      }}
      searchLabel="Produit, boutique ou catégorie"
      filterLabel="Tous les statuts"
      entries={products.map(p => ({
        id: p.id,
        group: labels[p.status],
        search: [p.name, p.shop?.name, p.categoryName].join(" "),
        content: (
          <>
            <div>
              <h2 className="font-semibold">{p.name}</h2>
              <p className="mt-1 text-sm">
                {p.base_price.toLocaleString("fr-FR")} {p.currency} · {labels[p.status]}
                {p.categoryName && " · " + p.categoryName}
              </p>
              <p className="mt-1 text-sm">
                {p.shop ? p.shop.name + " · " + getShopStatusLabel(p.shop.status) : "Boutique supprimée"}
              </p>
              {p.description && (
                <details className="mt-2 text-sm">
                  <summary>Description</summary>
                  <p className="mt-2 whitespace-pre-line">{p.description}</p>
                </details>
              )}
            </div>
            <div className="flex items-center gap-2">
              {p.status === "active" && p.shop?.status === "active" && (
                <MarketplaceLink type="produit" reference={p.id} />
              )}
              {canManageProducts && (
                <>
                  <ProductModerationActions productId={p.id} status={p.status} shopActive={p.shop?.status === "active"} />
                  <DeleteProductButton productId={p.id} imageUrls={p.images} />
                </>
              )}
            </div>
          </>
        ),
      }))}
    />
  );
}
