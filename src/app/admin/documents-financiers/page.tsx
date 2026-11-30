import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requirePermission, getCurrentUserRole } from "@/server/auth/roles";
import { issueReceiptAction } from "@/server/admin/receipt-actions";

export const dynamic="force-dynamic";

type DocumentRow={
 id:string;order_id:string;document_type:string;document_number:string;issued_at:string;
 verification_revoked_at:string|null;verification_token_hash:string|null;revocation_reason:string|null;
};
type OrderRow={id:string;order_number:string;status:string;total_amount:number;currency:string;created_at:string};
type PaidSummary={amount:number;currency:string;count:number};

function money(amount:number,currency:string){
 return new Intl.NumberFormat("fr-FR",{maximumFractionDigits:currency==="XOF"?0:2,minimumFractionDigits:currency==="XOF"?0:2}).format(amount)+" "+currency;
}
function date(value:string){
 return new Date(value).toLocaleString("fr-FR",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Niamey"});
}

export default async function AdminDocumentsFinanciersPage(){
 await requirePermission("finance.view");
 const isSuperAdmin=await getCurrentUserRole()==="super_admin";
 const admin=createSupabaseAdminClient();
 const [{data:documents,error:documentsError},{data:paidPayments,error:paymentsError}]=await Promise.all([
  admin.from("receipt_documents").select("id,order_id,document_type,document_number,issued_at,verification_revoked_at,verification_token_hash,revocation_reason").order("issued_at",{ascending:false}).limit(200),
  admin.from("payments").select("order_id,amount,currency").eq("status","paid").limit(1000)
 ]);
 if(documentsError)throw new Error("Impossible de charger le registre des reçus et factures.");
 if(paymentsError)throw new Error("Impossible de vérifier les paiements confirmés.");

 const paidByOrder=new Map<string,PaidSummary>();
 for(const payment of paidPayments??[]){
  const current=paidByOrder.get(payment.order_id)??{amount:0,currency:String(payment.currency).trim(),count:0};
  current.amount+=Number(payment.amount);
  current.count+=1;
  if(current.currency!==String(payment.currency).trim())current.currency="MULTI";
  paidByOrder.set(payment.order_id,current);
 }
 const orderIds=[...paidByOrder.keys()];
 const {data:orders,error:ordersError}=orderIds.length?await admin.from("orders").select("id,order_number,status,total_amount,currency,created_at").in("id",orderIds).order("created_at",{ascending:false}).limit(300):{data:[],error:null};
 if(ordersError)throw new Error("Impossible de charger les commandes payées.");

 const existingOrderIds=new Set((documents??[]).filter(document=>document.document_type==="receipt").map(document=>document.order_id));
 const eligibleOrders=((orders??[]) as OrderRow[]).filter(order=>{
  const paid=paidByOrder.get(order.id);
  return isSuperAdmin&&!existingOrderIds.has(order.id)&&order.status!=="cancelled"&&order.status!=="refunded"
   &&Boolean(paid)&&paid?.currency===String(order.currency).trim()
   &&Math.abs((paid?.amount??0)-Number(order.total_amount))<=0.01;
 });

 return <section className="revant-admin-documents space-y-6">
  <header className="sa-page-heading"><h1>Reçus et factures</h1><p>Registre des documents financiers immuables. Les reçus sont émis uniquement après vérification du montant payé et conservés dans un stockage privé.</p></header>

  {isSuperAdmin&&<section className="sa-panel rounded-2xl border p-5">
   <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-base font-bold">Commandes éligibles à un reçu</h2><p className="mt-1 text-xs text-[var(--sa-muted)]">Une commande apparaît ici lorsque les paiements marqués « payés » correspondent exactement au total de la commande.</p></div><span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-900">{eligibleOrders.length} à traiter</span></div>
   {eligibleOrders.length===0?<p className="mt-4 rounded-xl bg-[var(--sa-bg)] p-4 text-sm text-[var(--sa-muted)]">Aucune commande ne remplit actuellement les conditions d’émission. Aucun reçu fictif n’est créé.</p>:<div className="mt-4 space-y-2">{eligibleOrders.map(order=><div key={order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sa-border)] p-3"><div><p className="text-sm font-bold">{order.order_number}</p><p className="mt-1 text-xs text-[var(--sa-muted)]">{date(order.created_at)} · {order.status}</p><p className="mt-1 text-sm font-semibold">{money(Number(order.total_amount),order.currency)}</p></div><form action={issueReceiptAction}><input type="hidden" name="orderId" value={order.id}/><button type="submit" className="sa-primary-button rounded-lg px-4 py-2.5 text-xs font-bold">Émettre le reçu</button></form></div>)}</div>}
   <p className="mt-4 text-[11px] leading-relaxed text-[var(--sa-muted)]">L’émission est réservée au Super Admin. Le document confirme les paiements enregistrés dans Revant ; il ne remplace pas une facture fiscale.</p>
  </section>}

  <section className="sa-panel overflow-hidden rounded-2xl border">
   <div className="border-b border-[var(--sa-border)] p-5"><h2 className="text-base font-bold">Registre des documents émis</h2><p className="mt-1 text-xs text-[var(--sa-muted)]">{(documents??[]).length} document{(documents??[]).length>1?"s":""} · 200 plus récents maximum</p></div>
   {(documents??[]).length===0?<p className="p-6 text-sm text-[var(--sa-muted)]">Aucun reçu ou facture n’a encore été émis.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[var(--sa-bg)] text-xs text-[var(--sa-muted)]"><tr><th className="px-4 py-3">Numéro</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Commande</th><th className="px-4 py-3">Émis le</th><th className="px-4 py-3">Vérification</th><th className="px-4 py-3">Document</th></tr></thead><tbody>{(documents as DocumentRow[]).map(document=><tr key={document.id} className="border-t border-[var(--sa-border)]"><td className="px-4 py-3 font-mono text-xs font-semibold">{document.document_number}</td><td className="px-4 py-3">{document.document_type==="receipt"?"Reçu":"Facture"}</td><td className="px-4 py-3 font-mono text-xs">{document.order_id.slice(0,8)}</td><td className="px-4 py-3 text-xs">{date(document.issued_at)}</td><td className="px-4 py-3"><span className={document.verification_revoked_at?"text-red-700":document.verification_token_hash?"text-emerald-800":"text-amber-800"}>{document.verification_revoked_at?"Révoquée":document.verification_token_hash?"Vérifiable":"Non configurée"}</span></td><td className="px-4 py-3"><Link className="font-semibold text-[var(--sa-accent)] underline underline-offset-2" href={`/api/admin/receipts/${document.id}/pdf`}>Télécharger PDF</Link></td></tr>)}</tbody></table></div>}
  </section>
 </section>;
}
