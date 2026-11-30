import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/server/auth/roles";

type OrderStatus="pending"|"confirmed"|"processing"|"ready_for_delivery"|"shipped"|"delivered"|"cancelled"|"refunded"|"disputed";
const STATUS_LABEL:Record<OrderStatus,string>={
 pending:"En attente",confirmed:"Confirmée",processing:"En préparation",
 ready_for_delivery:"Prête pour livraison",shipped:"Expédiée",delivered:"Livrée",
 cancelled:"Annulée",refunded:"Remboursée",disputed:"En litige"
};
const STATUS_OPTIONS=Object.keys(STATUS_LABEL) as OrderStatus[];

type OrderRow={
 id:string;order_number:string;status:string;total_amount:number;currency:string;created_at:string;
 order_items:{product_name:string;variant_label:string|null;shops:{name:string}|null}[];
};
function money(value:number,currency:string){return new Intl.NumberFormat("fr-FR",{maximumFractionDigits:currency==="XOF"?0:2}).format(value)+" "+currency;}
function date(value:string){return new Date(value).toLocaleDateString("fr-FR",{timeZone:"Africa/Niamey"});}
function statusClass(status:string){
 if(status==="delivered")return "bg-emerald-50 text-emerald-800";
 if(status==="cancelled"||status==="refunded"||status==="disputed")return "bg-red-50 text-red-800";
 if(status==="pending")return "bg-amber-50 text-amber-900";
 return "bg-neutral-100 text-neutral-800";
}

export default async function AdminCommandesPage({searchParams}:{searchParams?:Promise<{q?:string;status?:string}>}){
 await requirePermission("support.manage");
 const params=await searchParams;
 const q=(params?.q??"").trim().slice(0,60);
 const selectedStatus:OrderStatus|""=STATUS_OPTIONS.includes(params?.status as OrderStatus)?(params?.status as OrderStatus):"";
 const supabase=createSupabaseAdminClient();
 let query=supabase.from("orders").select("id,order_number,status,total_amount,currency,created_at,order_items(product_name,variant_label,shops(name))").order("created_at",{ascending:false}).limit(200);
 if(q)query=query.ilike("order_number","%"+q+"%");
 if(selectedStatus)query=query.eq("status",selectedStatus);
 const {data,error}=await query;
 if(error)throw new Error("Impossible de charger les commandes administratives.");
 const orders=(data??[]) as unknown as OrderRow[];

 return <section className="space-y-5">
  <header className="sa-page-heading"><h1>Commandes</h1><p>Recherche et suivi des commandes enregistrées. Le statut d’une commande ne constitue pas une preuve de paiement.</p></header>
  <form method="get" className="sa-panel grid gap-3 rounded-2xl border p-4 sm:grid-cols-[minmax(0,1fr)_220px_auto_auto] sm:items-end">
   <label className="block space-y-1.5"><span className="text-xs font-semibold">Numéro de commande</span><input name="q" defaultValue={q} maxLength={60} placeholder="Ex. RV-2026-0001" className="sa-filter-input w-full"/></label>
   <label className="block space-y-1.5"><span className="text-xs font-semibold">Statut</span><select name="status" defaultValue={selectedStatus} className="sa-filter-input w-full"><option value="">Tous les statuts</option>{STATUS_OPTIONS.map(status=><option key={status} value={status}>{STATUS_LABEL[status]}</option>)}</select></label>
   <button type="submit" className="sa-primary-button rounded-lg px-4 py-2.5 text-xs font-bold">Filtrer</button>
   <Link href="/admin/commandes" className="sa-outline-button text-center">Réinitialiser</Link>
  </form>
  <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{orders.length} commande{orders.length>1?"s":""} affichée{orders.length>1?"s":""}</p><p className="text-xs text-[var(--sa-muted)]">200 résultats maximum par recherche</p></div>
  {orders.length===0?<p className="sa-panel rounded-2xl border p-6 text-sm text-[var(--sa-muted)]">Aucune commande ne correspond à ces filtres.</p>:<div className="grid gap-3">{orders.map(order=>{
   const first=order.order_items?.[0];
   const extra=Math.max(0,(order.order_items?.length??0)-1);
   return <article key={order.id} className="sa-panel flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between">
    <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-bold">{order.order_number}</p><span className={"rounded-full px-2.5 py-1 text-[11px] font-semibold "+statusClass(order.status)}>{STATUS_LABEL[order.status as OrderStatus]??order.status}</span></div><p className="mt-1 truncate text-sm text-[var(--sa-text)]">{first?.product_name??"Article indisponible"}{first?.variant_label?" · "+first.variant_label:""}{extra>0?" · +"+extra+" article(s)":""}</p><p className="mt-1 text-xs text-[var(--sa-muted)]">{first?.shops?.name??"Boutique"} · {date(order.created_at)}</p></div>
    <div className="flex items-center justify-between gap-3 sm:justify-end"><strong className="whitespace-nowrap text-sm">{money(Number(order.total_amount),order.currency)}</strong><Link href={"/admin/commandes/"+order.id} className="sa-outline-button whitespace-nowrap">Voir le détail</Link></div>
   </article>;
  })}</div>}
 </section>;
}
