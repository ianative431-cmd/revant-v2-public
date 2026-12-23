import Link from "next/link";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getShopByOwnerId } from "@/server/shops/shops";
import { getOrdersForShop } from "@/server/orders/orders";
import { generateQrCodeDataUrl } from "@/lib/qr";
import { getShopTypeLabel } from "@/content/shops/shop-type-labels";
import { env } from "@/lib/env";
import EditShopForm from "./EditShopForm";
import CopyShopLink from "./CopyShopLink";
import ShopReviewPanel from "./ShopReviewPanel";

import AccountHeader from "@/components/account/AccountHeader";
import Scene from "@/components/account/Scene";
import Image from "next/image";
import {
  Sparkles,
  ArrowUpRight,
  ChevronRight,
  Plus,
  Truck,
  Palette,
  BadgeCheck,
  Globe,
  Pencil,
  QrCode,
  ClipboardList,
  Clock,
  PackageCheck,
  Boxes,
  Store,
  PackageX,
  Hourglass,
} from "lucide-react";
export default async function MaBoutiquePage() {
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const shop = await getShopByOwnerId(supabase, user.id);

  if (!shop)
    return (
      <main className="desk narrow">
        <AccountHeader title="Ma boutique" />
        <section className="desk-banner">
          <div>
            <span className="desk-eyebrow">Espace vendeur</span>
            <h2>Ta première vitrine</h2>
            <Link className="desk-button bright" href="/boutiques/creer">
              Créer ma boutique
            </Link>
          </div>
          <Scene shop />
        </section>
      </main>
    );
  const [productTotalResult, activeProductsResult, pendingProductsResult, outOfStockResult, orders] =
    await Promise.all([
      supabase.from("products").select("id", { count: "exact", head: true }).eq("shop_id", shop.id),
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", shop.id)
        .eq("status", "active"),
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", shop.id)
        .eq("status", "pending"),
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", shop.id)
        .eq("status", "active")
        .lte("stock_quantity", 0),
      getOrdersForShop(supabase, shop.id),
    ]);

  const results = [productTotalResult, activeProductsResult, pendingProductsResult, outOfStockResult];
  if (results.some((result) => result.error)) {
    throw new Error("Impossible de calculer les indicateurs réels de la boutique.");
  }
  const pendingOrders = orders.filter((order) => order.status === "pending").length;
  const inProgressOrders = orders.filter((order) =>
    ["confirmed", "processing", "ready_for_delivery", "shipped"].includes(order.status),
  ).length;
  const deliveredOrders = orders.filter((order) => order.status === "delivered").length;

  const publicUrl = env.siteUrl() + "/shop/" + shop.slug;
  const qrCodeDataUrl = shop.status === "active" ? await generateQrCodeDataUrl(publicUrl) : null;
  const hasContact = Boolean(shop.phone?.trim() || shop.whatsapp?.trim());

  const products = "/compte/boutique/produits",
    sales = "/compte/boutique/commandes";
  const groups = [
    [
      "Commandes",
      sales,
      [
        ["À confirmer", pendingOrders, "?etat=pending", Clock],
        ["En cours", inProgressOrders, "?etat=progress", Truck],
        ["Livrées", deliveredOrders, "?etat=delivered", PackageCheck],
        ["Total des commandes", orders.length, "", ClipboardList],
      ],
    ],
    [
      "Mes annonces",
      products,
      [
        ["Stock épuisé", outOfStockResult.count, "?filtre=stock", PackageX],
        ["En attente", pendingProductsResult.count, "?filtre=pending", Hourglass],
        ["En ligne", activeProductsResult.count, "?filtre=active", Store],
        ["Total des annonces", productTotalResult.count, "", Boxes],
      ],
    ],
  ] as const;
  const tools = [
    ["Personnaliser la vitrine", "personnaliser", Palette],
    ["Vérification", "verification", BadgeCheck],
    ["Réseaux sociaux", "reseaux", Globe],
  ] as const;
  return (
    <main className="desk">
      <AccountHeader title="Ma boutique">
        <Link className="desk-icon solid" aria-label="Ajouter une annonce" href={products + "/nouveau"}>
          <Plus />
        </Link>
      </AccountHeader>
      <section className="desk-banner">
        <div>
          <span className="desk-eyebrow">
            {
              {
                active: "Boutique publiée",
                pending: "En validation",
                suspended: "Suspendue",
                closed: "Fermée",
                draft: "Brouillon",
              }[shop.status]
            }
          </span>
          <h2>{shop.name}</h2>
          {shop.status === "active" && (
            <Link href={"/shop/" + shop.slug} className="desk-button bright">
              Voir la vitrine <ArrowUpRight size={16} />
            </Link>
          )}
        </div>
        <Scene shop />
      </section>
      {shop.status !== "active" && (
        <div className="mt-4">
          <ShopReviewPanel status={shop.status} hasContact={hasContact} />
        </div>
      )}
      <Link className="desk-row" href="/compte/boutique/studio">
        <span className="desk-mark"><Sparkles size={20} /></span>
        Studio · Stories et Boost
        <ChevronRight size={18} />
      </Link>
      <Link className="desk-row" href="/compte/livraisons?vue=boutique">
        <span className="desk-mark">
          <Truck size={20} />
        </span>
        Gérer les livraisons
        <ChevronRight size={18} />
      </Link>
      <Link className="desk-row" href="/compte/boutique/fournisseurs">
        <span className="desk-mark"><Boxes size={20} /></span>
        <span>Fournisseurs<small>Approvisionnement en gros</small></span>
        <ChevronRight size={18} />
      </Link>
      <div className="desk-columns">
        {groups.map(([title, path, metrics]) => (
          <section key={title}>
            <div className="desk-heading">
              <h2>{title}</h2>
              <Link href={path} aria-label={title}>
                Tout voir <ChevronRight size={15} />
              </Link>
            </div>
            <div className="desk-metrics">
              {metrics.map(([label, count, filter, Icon]) => (
                <Link key={label} href={path + filter} className="desk-metric">
                  <span>
                    <span className="desk-mark">
                      <Icon size={18} />
                    </span>
                    <ArrowUpRight size={15} />
                  </span>
                  <strong>{count ?? 0}</strong>
                  <small>{label}</small>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className="desk-heading">
        <h2>Ma vitrine</h2>
      </div>
      <section className="desk-card desk-menu">
        <details>
          <summary className="desk-row">
            <span className="desk-mark">
              <Pencil size={18} />
            </span>
            <span>
              Informations de la boutique
              <small>
                {getShopTypeLabel(shop)} · ID {shop.id.slice(0, 8)}
              </small>
            </span>
            <ChevronRight size={17} />
          </summary>
          <div>
            <EditShopForm
              initialName={shop.name}
              initialDescription={shop.description ?? ""}
              initialSlug={shop.slug}
            />
          </div>
        </details>
        {tools.map(([label, path, Icon]) => (
          <Link key={path} href={"/compte/boutique/" + path} className="desk-row">
            <span className="desk-mark">
              <Icon size={19} />
            </span>
            {label}
            <ChevronRight size={17} />
          </Link>
        ))}
        <details>
          <summary className="desk-row">
            <span className="desk-mark">
              <QrCode size={19} />
            </span>
            Partager ma boutique
            <ChevronRight size={17} />
          </summary>
          <div className="text-center">
            {qrCodeDataUrl ? (
              <>
                <Image
                  unoptimized
                  src={qrCodeDataUrl}
                  width={190}
                  height={190}
                  alt="QR code de la boutique"
                  className="mx-auto mb-3 bg-white p-3 rounded-xl"
                />
                <CopyShopLink url={publicUrl} />
              </>
            ) : (
              "Le lien et le QR code seront disponibles après publication."
            )}
          </div>
        </details>
      </section>
    </main>
  );
}
