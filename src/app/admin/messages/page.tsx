import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin, getCurrentUserPermissions } from "@/server/auth/roles";
import Activity from "../_components/Activity";

export const dynamic = "force-dynamic";

export default async function AdminMessagesPage() {
  await requireAdmin();
  const keys = await getCurrentUserPermissions();
  if (!keys.includes("messages.view") && !keys.includes("support.manage")) redirect("/admin");
  const { data, error } = await createSupabaseAdminClient()
    .from("conversations")
    .select("id, buyer_id, seller_id, shop_id, created_at, updated_at")
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Impossible de charger les conversations.");
  const items = data ?? [];
  const weekAgo = new Date().getTime() - 7 * 86400000;
  const active = (item: typeof items[number]) => Date.parse(item.updated_at) >= weekAgo;
  const date = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Niamey",
  });

  return (
    <Activity
      title="Conversations"
      description="Activité des 100 dernières conversations, en heure de Niamey. Le contenu des échanges reste privé."
      shortcut={keys.includes("support.manage") ? { label: "Centre de support", href: "/admin/support" } : undefined}
      metrics={[
        { label: "Conversations", value: items.length, icon: "messages" },
        { label: "Actives sur 7 jours", value: items.filter(active).length, icon: "active" },
        { label: "Boutiques concernées", value: new Set(items.flatMap(i => i.shop_id ? [i.shop_id] : [])).size, icon: "shops" },
      ]}
      empty={{
        title: "Aucune conversation enregistrée",
        description: "Dès qu’un acheteur contacte un vendeur, tu retrouveras ici les références et la date de leur dernier échange.",
      }}
      searchLabel="Rechercher une référence"
      filterLabel="Toute activité"
      columns={[
        { key: "id", label: "Conversation" }, { key: "activity", label: "Dernière activité" },
        { key: "buyer", label: "Acheteur" }, { key: "seller", label: "Vendeur" },
        { key: "shop", label: "Boutique" }, { key: "created", label: "Création" },
      ]}
      entries={items.map(i => ({
        group: active(i) ? "Ces 7 derniers jours" : "Plus de 7 jours",
        row: {
          id: i.id.slice(0, 8), buyer: i.buyer_id.slice(0, 8), seller: i.seller_id.slice(0, 8),
          shop: i.shop_id?.slice(0, 8) ?? null, created: date.format(new Date(i.created_at)),
          activity: date.format(new Date(i.updated_at)),
        },
      }))}
    />
  );
}
