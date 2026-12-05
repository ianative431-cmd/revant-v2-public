import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSuperAdmin } from "@/server/auth/roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getActiveProducts } from "@/server/products/products";
import MarketingLinks from "./MarketingLinks";

export const dynamic="force-dynamic";
export default async function NexusPage(){
  await requireSuperAdmin();
  const db=createSupabaseAdminClient() as unknown as SupabaseClient;
  const [totals,products]=await Promise.all([db.rpc("nexus_event_totals",{p_days:30}),getActiveProducts(db,{limit:48,inStockOnly:true})]);
  const map=new Map<string,number>((totals.data??[]).map((r:{event_type:string;total:number})=>[r.event_type,Number(r.total)]));
  return <section className="space-y-6">
    <header className="sa-page-heading"><h1>REVANT NEXUS</h1><p>Intelligence commerciale et Marketing Studio — Super Admin.</p></header>
    <p className="text-xs text-[var(--sa-muted)]">Les compteurs représentent des interactions, pas des visiteurs uniques ni des achats confirmés. Ils ne contiennent aucun identifiant de client.</p>
    {totals.error?<p role="status">Les statistiques NEXUS ne sont pas disponibles.</p>:<div className="grid gap-3 sm:grid-cols-2">
      {[["product_click","Clics produits"],["product_view","Consultations produits"]].map(([key,label])=><article key={key} className="sa-reference-card p-5"><p className="text-sm">{label} · 30 jours</p><p className="mt-2 text-3xl font-bold tabular-nums">{(map.get(key)??0).toLocaleString("fr-FR")}</p></article>)}
    </div>}
    <MarketingLinks products={products.map(p=>({id:p.id,name:p.name}))} />
    <div className="flex flex-wrap gap-3"><Link className="sa-primary-button rounded-lg px-4 py-3 text-sm" href="/admin/notifications">Studio de notifications</Link><Link className="rounded-lg border px-4 py-3 text-sm" href="/admin/analytics">Analytique globale</Link></div>
  </section>;
}
