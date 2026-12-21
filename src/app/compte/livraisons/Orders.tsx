import {termsFor} from "@/server/studio/db";
import Scene from "@/components/account/Scene";
import Link from "next/link";
import { PackageOpen, CircleAlert } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getShopByOwnerId } from "@/server/shops/shops";
import { getOrdersForBuyer, getOrdersForShop } from "@/server/orders/orders";
import { canRequestDelivery, deliveryProgress } from "@/lib/delivery-progress.mjs";
import RequestDeliveryButton from "../boutique/commandes/RequestDeliveryButton";
import Progress from "./Progress";

const filters = [
  ["actives", "En cours"],
  ["incidents", "Incidents"],
  ["terminees", "Historique"],
];
const panel = "desk-card space-y-4 mt-4";
const action = "desk-button";
export default async function Orders({
  seller,
  userId,
  filter,
}: {
  seller: boolean;
  userId: string;
  filter?: string;
}) {
  const supabase = await createSupabaseServerClient();
  const shop = seller ? await getShopByOwnerId(supabase, userId) : null;
  if (seller && !shop)
    return (
      <section className={panel}>
        <h2 className="font-bold">Livraisons de ma boutique</h2>
        <p>Crée ta boutique pour préparer les commandes et demander un livreur.</p>
        <Link className={action} href="/compte/boutique">
          Ma boutique
        </Link>
      </section>
    );
  const orders = shop ? await getOrdersForShop(supabase, shop.id) : await getOrdersForBuyer(supabase);
  const group = filters.find(([key]) => key === filter)?.[0] ?? "actives";
  const matches = (key: string) => orders.filter((o) => deliveryProgress(o.status, o.delivery).group === key);
  const visible = matches(group);
  const count = matches("actives").length;
  const terms=shop?await termsFor(visible.map(o=>o.id),{shop:shop.id}):null;
  return (
    <>
      <section className="desk-banner">
        <div>
          <span className="desk-eyebrow">{shop ? shop.name : "Mes achats"}</span>
          <h2>
            {count === 0
              ? "Aucun colis en cours"
              : count + " livraison" + (count > 1 ? "s" : "") + " en cours"}
          </h2>
          <Link
            className="desk-button bright"
            href={seller ? "/compte/boutique/commandes" : "/compte/commandes"}
          >
            Commandes →
          </Link>
        </div>
        <Scene />
      </section>
      <div>
        <nav aria-label="Filtrer les livraisons" className="desk-tabs">
          {" "}
          {filters.map(([key, label]) => (
            <Link
              prefetch={false}
              key={key}
              href={"/compte/livraisons?vue=" + (seller ? "boutique" : "achats") + "&etat=" + key}
              aria-current={group === key ? "page" : undefined}
            >
              {label} · {matches(key).length}
            </Link>
          ))}
        </nav>
      </div>
      {!visible.length && (
        <section className={panel + " desk-empty"}>
          <PackageOpen className="mx-auto text-brand-accent" size={32} aria-hidden />
          <h3 className="font-semibold">
            {group === "actives"
              ? "Aucune livraison en cours"
              : group === "incidents"
                ? "Aucun incident signalé"
                : "Aucune livraison terminée"}
          </h3>
          {!seller && group === "actives" && (
            <p className="text-sm text-brand-muted">
              Pour une commande sans compte, utilise le lien de suivi reçu à la confirmation.
            </p>
          )}
          <Link className={action} href={seller ? "/compte/boutique/commandes" : "/compte/commandes"}>
            Toutes les commandes
          </Link>
        </section>
      )}
      {visible.map((order) => {
        const delivery = order.delivery;
        const details = seller
          ? "/compte/boutique/commandes#commande-" + order.id
          : "/compte/commandes/" + order.id;
        const ready = seller && canRequestDelivery(order.status, delivery);
        const date = order.placed_at || order.created_at;
        return (
          <article key={order.id} className={panel + " [overflow-wrap:anywhere]"}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">{order.order_number}</h3>
              <time className="text-xs text-brand-muted" dateTime={date}>
                {new Date(date).toLocaleDateString("fr-FR", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </time>
            </div>
            <p className="text-sm">
              {order.items.map((i) => i.quantity + " × " + i.product_name).join(" · ")}
            </p>
            <Progress status={order.status} delivery={delivery} />
            {group === "incidents" && (
              <p className="text-sm">
                <CircleAlert className="mr-1 inline" size={16} />
                {delivery?.failure_reason || "Consulte la commande ou contacte l’assistance pour la suite."}
              </p>
            )}
            {group === "actives" && (
              <>
                {order.status === "pending" && (
                  <p className="text-sm text-brand-muted">
                    {seller
                      ? "Vérifie les articles et les coordonnées avant de confirmer la commande."
                      : "La boutique doit confirmer ta commande."}
                  </p>
                )}
                {seller && order.guest_city && <p className="text-sm">Destination · {order.guest_city}</p>}
                {ready && (
                  <>
                    <p className="text-sm text-brand-muted">
                      Vérifie le lieu de retrait et confirme les frais avec l’acheteur avant de demander un
                      livreur.
                    </p>
                    {terms?.has(order.id)&&terms.get(order.id)?.state!=="accepted" ?
                       <Link className={action} href={"/compte/boutique/commandes#commande-"+order.id}>Suivre l’accord sur les frais</Link> :
                       <RequestDeliveryButton orderId={order.id} />}
                  </>
                )}
                {!seller && delivery?.status === "in_transit" && (
                  <div className="rounded-2xl bg-brand-bg p-3 text-sm">
                    <p>Présente le code au livreur uniquement quand tu reçois ton colis.</p>
                    <Link
                      href={"/compte/notifications#remise-" + order.id}
                      prefetch={false}
                      className="inline-flex min-h-11 items-center font-bold underline"
                    >
                      Retrouver mon code de remise
                    </Link>
                  </div>
                )}
              </>
            )}
            <div className="flex flex-wrap gap-2">
              <Link prefetch={false} href={details} className={action}>
                {seller && order.status === "pending" ? "Vérifier et confirmer" : "Voir la commande"}
              </Link>
              {group === "incidents" && (
                <Link className={action} href="/compte/support">
                  Assistance
                </Link>
              )}
              {!seller && order.status === "delivered" && (
                <Link className={action} href={details + "/recu"}>
                  Reçu
                </Link>
              )}
            </div>
          </article>
        );
      })}
    </>
  );
}
