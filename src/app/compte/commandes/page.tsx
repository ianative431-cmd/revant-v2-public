import AccountHeader from "@/components/account/AccountHeader";
import { Truck } from "lucide-react";
import Link from "next/link";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getOrdersForBuyer } from "@/server/orders/orders";
import BuyerOrderActions from "./BuyerOrderActions";
import NativeDeliveryActivityButton from "./NativeDeliveryActivityButton";
import type { OrderStatus } from "@/types/order";

const DELIVERY_STATUS_LABEL: Record<string, string> = {
  unassigned: "Recherche d’un livreur",
  assigned: "Livreur assigné",
  picked_up: "Commande récupérée",
  in_transit: "En route",
  delivered: "Livrée",
  failed: "Incident de livraison",
  cancelled: "Livraison annulée",
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "En attente de confirmation du vendeur",
  confirmed: "Confirmée par le vendeur",
  processing: "En préparation",
  ready_for_delivery: "Prête à livrer",
  shipped: "En livraison",
  delivered: "Livrée",
  cancelled: "Annulée",
  refunded: "Remboursée",
  disputed: "En litige",
};

const ACTIVE_DELIVERY_STATES = new Set<string>(["assigned", "picked_up", "in_transit"]);
const CLOSED_ORDER_STATES = new Set<string>(["delivered", "cancelled", "refunded"]);

export default async function MesCommandesPage() {
  await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const orders = await getOrdersForBuyer(supabase);

  return (
    <div className="desk narrow">
      <div>
        <AccountHeader title="Mes commandes">
          <Link className="desk-icon solid" aria-label="Livraisons" href="/compte/livraisons?vue=achats">
            <Truck size={19} />
          </Link>
        </AccountHeader>
        {orders.length === 0 ? (
          <p className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-12 text-center text-sm text-[var(--brand-muted)]">
            Aucune commande dans cette sélection.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {orders.map((order) => {
              const deliveryStatus = order.delivery?.status ?? null;
              const activeDelivery = deliveryStatus !== null && ACTIVE_DELIVERY_STATES.has(deliveryStatus);
              const progress =
                deliveryStatus === "assigned"
                  ? 0.25
                  : deliveryStatus === "picked_up"
                    ? 0.55
                    : deliveryStatus === "in_transit"
                      ? 0.85
                      : 0;
              const firstItem = order.items[0];
              const itemTitle = firstItem
                ? `${firstItem.product_name}${firstItem.variant_label ? `, taille ${firstItem.variant_label}` : ""}`
                : "Commande Revant";

              return (
                <article
                  key={order.id}
                  className="revant-buyer-order-card rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4 shadow-sm sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">Commande {order.order_number}</p>
                      <p className="mt-1 text-xs text-[var(--brand-muted)]">
                        {new Date(order.created_at).toLocaleDateString("fr-FR")}
                      </p>
                    </div>
                    <span className="max-w-full rounded-full bg-brand-bg px-3 py-1.5 text-[11px] font-semibold leading-snug text-brand-text">
                      {STATUS_LABEL[order.status]}
                    </span>
                  </div>
                  <div className="mt-3 space-y-2 border-t border-[var(--brand-border)] pt-3">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate">
                          {item.product_name} {item.variant_label ? `· Taille : ${item.variant_label}` : ""} ×{" "}
                          {item.quantity}
                        </span>
                        <span className="shrink-0 font-semibold">
                          {Number(item.line_total).toLocaleString("fr-FR")} {item.currency.trim()}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-sm font-bold">
                    Total : {Number(order.total_amount).toLocaleString("fr-FR")} {order.currency.trim()}
                  </p>
                  {order.delivery && (
                    <p className="mt-2 text-xs text-[var(--brand-muted)]">
                      Livraison : {DELIVERY_STATUS_LABEL[deliveryStatus ?? ""] ?? deliveryStatus}
                    </p>
                  )}
                  {activeDelivery && (
                    <NativeDeliveryActivityButton
                      action="start"
                      orderReference={order.order_number}
                      itemTitle={itemTitle}
                      status={DELIVERY_STATUS_LABEL[deliveryStatus ?? ""] ?? "Livraison en cours"}
                      detail={DELIVERY_STATUS_LABEL[deliveryStatus ?? ""] ?? "Livraison en cours"}
                      progress={progress}
                    />
                  )}
                  {CLOSED_ORDER_STATES.has(order.status) && (
                    <NativeDeliveryActivityButton action="end" orderReference={order.order_number} />
                  )}
                  {order.status === "pending" && (
                    <div className="mt-3">
                      <BuyerOrderActions orderId={order.id} />
                    </div>
                  )}
                  <Link
                    href={`/compte/commandes/${order.id}`}
                    className="mt-3 inline-flex min-h-11 items-center rounded-full border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-2 text-xs font-semibold text-[var(--brand-text)] transition hover:border-[var(--brand-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)]"
                  >
                    Voir le détail
                  </Link>
                  {order.status === "delivered" && (
                    <Link
                      href={`/compte/commandes/${order.id}/recu`}
                      className="ml-2 mt-3 inline-flex min-h-11 items-center rounded-full px-3 py-2 text-xs font-semibold text-[var(--brand-muted)] underline underline-offset-4 hover:text-[var(--brand-text)]"
                    >
                      Voir le reçu de commande
                    </Link>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
