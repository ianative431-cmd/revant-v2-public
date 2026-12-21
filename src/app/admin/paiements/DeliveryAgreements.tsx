import { studioDb } from "@/server/studio/db";
import AdminDataTable from "../_components/AdminDataTable";

export default async function DeliveryAgreements() {
  const db = studioDb();
  const { data, error } = await db
    .from("delivery_terms")
    .select("state,order_id,subtotal,fee,updated_at")
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) return <p role="status">Accords de livraison indisponibles.</p>;
  const orders = data.length
    ? await db
        .from("orders")
        .select("id,order_number,status")
        .in(
          "id",
          data.map((d) => d.order_id),
        )
    : null;
  const labels = { proposed: "À confirmer", accepted: "Accepté", declined: "À renégocier" };
  const rows = data.map((d) => {
    const order = orders?.data?.find((o) => o.id === d.order_id);
    return {
      commande: order?.order_number ?? d.order_id.slice(0, 8),
      accord: order?.status === "cancelled" ? "Commande annulée" : labels[d.state],
      livraison: d.fee.toLocaleString("fr-FR") + " FCFA",
      total: (d.subtotal + d.fee).toLocaleString("fr-FR") + " FCFA",
      date: new Date(d.updated_at).toLocaleString("fr-FR", { timeZone: "Africa/Niamey" }),
    };
  });
  return (
    <details data-inline-section="" className="rounded-2xl border border-brand-border p-4">
      <summary className="min-h-11 cursor-pointer content-center font-bold">
        Paiement à la livraison · {rows.length} derniers accords
      </summary>
      <p className="mb-3 text-sm">
        L’accord porte sur le prix. Seule une preuve de règlement confirme l’encaissement.
      </p>
      {rows.length ? (
        <AdminDataTable
          rows={rows}
          columns={[
            { key: "commande", label: "Commande" },
            { key: "accord", label: "Accord" },
            { key: "livraison", label: "Livraison" },
            { key: "total", label: "Total" },
            { key: "date", label: "Actualisé au Niger" },
          ]}
        />
      ) : (
        <p>Aucune proposition de livraison.</p>
      )}
    </details>
  );
}
