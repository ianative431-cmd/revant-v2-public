// Order status takes priority over a stale delivery record on closed orders.
export function deliveryProgress(status, delivery) {
  if (status === "cancelled" || status === "refunded")
    return { group: "terminees", step: 0, label: status === "refunded" ? "Remboursée" : "Commande annulée" };
  if (status === "disputed") return { group: "incidents", step: 0, label: "En litige" };
  if (status === "delivered" || delivery?.status === "delivered")
    return { group: "terminees", step: 5, label: "Livrée" };
  switch (delivery?.status) {
    case "failed":
      return { group: "incidents", step: 0, label: "Incident de livraison" };
    case "cancelled":
      return { group: "incidents", step: 0, label: "Livraison annulée" };
    case "in_transit":
      return { group: "actives", step: 4, label: "En route" };
    case "picked_up":
      return { group: "actives", step: 3, label: "Colis récupéré" };
    case "assigned":
      return { group: "actives", step: 2, label: "Livreur attribué" };
    case "unassigned":
      if (delivery.requested_at) return { group: "actives", step: 1, label: "Recherche de livreur" };
  }
  if (status === "pending") return { group: "actives", step: 0, label: "À confirmer" };
  if (status === "shipped") return { group: "actives", step: 4, label: "Expédiée" };
  return {
    group: "actives",
    step: 1,
    label: status === "ready_for_delivery" ? "Prête à livrer" : "En préparation",
  };
}

export function canRequestDelivery(status, delivery) {
  return (
    status === "confirmed" &&
    (!delivery || (delivery.status === "unassigned" && !delivery.requested_at && !delivery.driver_id))
  );
}
