import Moderation from "./Moderation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCurrentUserRole, requirePermission } from "@/server/auth/roles";
import Activity from "../_components/Activity";

export const dynamic = "force-dynamic";
const labels = {
  draft: "Brouillon", pending: "En attente", active: "Active",
  paused: "En pause", completed: "Terminée", rejected: "Refusée",
};
const date = (value: string | null) => value
  ? new Date(value).toLocaleDateString("fr-FR", { timeZone: "Africa/Niamey" }) : null;

export default async function AdminPromotionsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  await requirePermission("marketing.manage");
  const owner = (await getCurrentUserRole()) === "super_admin";
  const { data, error } = await createSupabaseAdminClient()
    .from("store_promotions")
    .select("id, shop_id, status, placement, budget, start_at, end_at, views, visits, clicks, favorites, attributed_sales, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  const items = data ?? [];
  const moderation = <Moderation result={(await searchParams).result} />;

  return (
    <div className="space-y-5">
      {error ? <><div role="alert"><h1>Promotions</h1>Suivi des campagnes indisponible. Réessaie dans un instant.</div>{moderation}</> : (
        <Activity
          title="Promotions"
          beforeList={moderation}
          description="Résultats des 100 dernières campagnes sponsorisées des boutiques. Les stories et les boosts se modèrent séparément ci-dessous."
          shortcut={owner ? { label: "Studio marketing", href: "/admin/nexus" } : undefined}
          metrics={[
            { label: "Campagnes actives", value: items.filter(i => i.status === "active").length, icon: "promotions" },
            { label: "Vues", value: items.reduce((n, i) => n + Number(i.views), 0), icon: "views" },
            { label: "Clics", value: items.reduce((n, i) => n + Number(i.clicks), 0), icon: "clicks" },
          ]}
          empty={{
            title: "Aucune campagne sponsorisée",
            description: "Lorsqu’une boutique lance une campagne, tu pourras suivre ses vues, ses clics et les ventes attribuées.",
          }}
          searchLabel="Emplacement, boutique ou référence"
          filterLabel="Tous les statuts"
          columns={[
            { key: "id", label: "Campagne" }, { key: "shop", label: "Boutique" },
            { key: "status", label: "Statut" }, { key: "placement", label: "Placement" },
            { key: "budget", label: "Budget" }, { key: "start", label: "Début" },
            { key: "end", label: "Fin" }, { key: "views", label: "Vues" }, { key: "visits", label: "Visites" },
            { key: "clicks", label: "Clics" }, { key: "favorites", label: "Favoris" },
            { key: "sales", label: "Ventes attribuées" },
          ]}
          entries={items.map(i => ({
            group: labels[i.status],
            row: {
              id: i.id.slice(0, 8), shop: i.shop_id.slice(0, 8), status: labels[i.status], placement: i.placement,
              budget: Number(i.budget).toLocaleString("fr-FR") + " XOF", start: date(i.start_at), end: date(i.end_at),
              views: i.views, visits: i.visits, clicks: i.clicks, favorites: i.favorites,
              sales: Number(i.attributed_sales).toLocaleString("fr-FR") + " XOF",
            },
          }))}
        />
      )}
    </div>
  );
}
