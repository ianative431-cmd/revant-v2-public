import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { History, MessagesSquare, Send } from "lucide-react";
import { messageAccess } from "@/server/admin/broadcast-access";
import Broadcast from "./Broadcast";
import "./messages.css";
import Activity from "../_components/Activity";

export const dynamic = "force-dynamic";

const tabs = [
  { key: "diffusion", label: "Écrire", icon: Send },
  { key: "historique", label: "Envois", icon: History },
  { key: "suivi", label: "Conversations", icon: MessagesSquare },
];

export default async function AdminMessagesPage({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const { actor, canSend, canView, owner, support } = await messageAccess();
  if (!canView) redirect("/admin");
  if (!canSend) return <Conversations support={support} />;
  const { vue } = await searchParams;
  const current = tabs.find(tab => tab.key === vue)?.key ?? "diffusion";
  return (
    <div className="direct-desk">
      <h1>Messagerie</h1>
      <nav aria-label="Messagerie">
        {tabs.map(({ key, label, icon: Icon }) => (
          <Link key={key} href={"/admin/messages?vue=" + key} prefetch={false}
            aria-current={current === key ? "page" : undefined}>
            <Icon size={17} aria-hidden />{label}
          </Link>
        ))}
      </nav>
      {current === "diffusion" ? <Compose /> : current === "historique"
        ? <Sent actor={actor.id} owner={owner} /> : <Conversations support={support} />}
    </div>
  );
}

async function Compose() {
  const { count, error } = await createSupabaseAdminClient()
    .from("profiles").select("id", { count: "exact", head: true }).eq("is_suspended", false);
  return <Broadcast initialId={randomUUID()} activeCount={error ? null : count} />;
}

const states: Record<string, string> = { sent: "Envoyé", sending: "En cours", partial: "Partiel", failed: "Échec" };
async function Sent({ actor, owner }: { actor: string; owner: boolean }) {
  let query = createSupabaseAdminClient().from("notification_campaigns")
    .select("id,title,body,notification_type,status,recipient_count,created_at")
    .eq("action_url", "/messages/revant").order("created_at", { ascending: false }).limit(40);
  if (!owner) query = query.eq("created_by", actor);
  const { data, error } = await query;
  if (error) return <p role="alert">Historique indisponible. Vérifie l’envoi avant de le renouveler.</p>;
  return (
    <section className="direct-panel direct-history">
      <h2>{owner ? "Dernières diffusions" : "Mes dernières diffusions"}</h2>
      <p>Les compteurs indiquent le nombre de messages déposés. Ils ne mesurent pas les lectures.</p>
      {!data.length && <p>Aucun envoi enregistré.</p>}
      {data.map(item => (
        <details key={item.id}>
          <summary>
            <span><strong>{item.title}</strong><small>{item.notification_type === "promotion" ? "Promotion" : "Information"} · {new Date(item.created_at).toLocaleString("fr-FR", { timeZone: "Africa/Niamey" })}</small></span>
            <span>{states[item.status] ?? "À vérifier"} · {item.recipient_count.toLocaleString("fr-FR")}</span>
          </summary>
          <p className="whitespace-pre-wrap">{item.body}</p>
        </details>
      ))}
    </section>
  );
}

async function Conversations({ support }: { support: boolean }) {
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
      shortcut={support ? { label: "Centre de support", href: "/admin/support" } : undefined}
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
