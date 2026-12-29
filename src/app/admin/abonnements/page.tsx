import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/server/auth/roles";
import Activity from "../_components/Activity";

export const dynamic = "force-dynamic";
const labels = { active: "Actif", past_due: "En retard", cancelled: "Résilié", expired: "Expiré" };
const date = (value: string | null) => value
  ? new Date(value).toLocaleDateString("fr-FR", { timeZone: "Africa/Niamey" }) : null;

export default async function AdminAbonnementsPage() {
  await requirePermission("finance.view");
  const { data, error } = await createSupabaseAdminClient()
    .from("store_subscriptions")
    .select("id, shop_id, owner_id, plan_name, amount, currency, status, provider, started_at, current_period_start, current_period_end, cancelled_at, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Impossible de charger les abonnements.");
  const items = data ?? [];
  const now = new Date().getTime();
  const active = items.filter(i => i.status === "active");
  const ending = active.filter(i => {
    const end = i.current_period_end && Date.parse(i.current_period_end);
    return end && end >= now && end <= now + 7 * 86400000;
  });

  return (
    <Activity
      title="Abonnements des boutiques"
      description="Suivi des 100 derniers contrats enregistrés. Aucun prélèvement ni renouvellement automatique depuis cet écran."
      shortcut={{ label: "Suivi des paiements", href: "/admin/paiements" }}
      metrics={[
        { label: "Contrats actifs", value: active.length, icon: "subscriptions" },
        { label: "Échéances sous 7 jours", value: ending.length, icon: "pending" },
        { label: "En retard", value: items.filter(i => i.status === "past_due").length, icon: "pending" },
      ]}
      empty={{
        title: "Aucun contrat enregistré",
        description: "Le premier abonnement d’une boutique apparaîtra ici avec son offre, son tarif et sa prochaine échéance.",
      }}
      searchLabel="Offre, boutique ou référence"
      filterLabel="Tous les statuts"
      columns={[
        { key: "shop", label: "Boutique" }, { key: "offer", label: "Offre" }, { key: "status", label: "Statut" },
        { key: "price", label: "Tarif" }, { key: "end", label: "Fin de période" },
        { key: "start", label: "Début de période" }, { key: "provider", label: "Prestataire" },
        { key: "opened", label: "Début du contrat" }, { key: "cancelled", label: "Résiliation" },
        { key: "owner", label: "Propriétaire" }, { key: "id", label: "Référence" },
      ]}
      entries={items.map(i => ({
        group: labels[i.status],
        row: {
          id: i.id.slice(0, 8), shop: i.shop_id.slice(0, 8), owner: i.owner_id.slice(0, 8),
          offer: i.plan_name, price: Number(i.amount).toLocaleString("fr-FR") + " " + i.currency,
          status: labels[i.status], provider: i.provider, opened: date(i.started_at),
          start: date(i.current_period_start), end: date(i.current_period_end), cancelled: date(i.cancelled_at),
        },
      }))}
    />
  );
}
