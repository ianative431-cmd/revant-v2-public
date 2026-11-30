import Link from "next/link";
import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/server/auth/roles";

export const dynamic="force-dynamic";
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUS_LABEL:Record<string,string>={pending:"En attente",confirmed:"Confirmée",processing:"En préparation",ready_for_delivery:"Prête pour livraison",shipped:"Expédiée",delivered:"Livrée",cancelled:"Annulée",refunded:"Remboursée",disputed:"En litige"};
function money(value:number,currency:string){return new Intl.NumberFormat("fr-FR",{maximumFractionDigits:currency==="XOF"?0:2}).format(value)+" "+currency;}
function date(value:string|null){return value?new Date(value).toLocaleString("fr-FR",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Niamey"}):"—";}
function mask(value:string|null){return value?(value.length>4?"••••"+value.slice(-4):"••••"):"—";}

export default async function AdminCommandeDetailPage({params}:{params:Promise<{id:string}>}){
 await requirePermission("support.manage");
 const {id}=await params;
 if(!UUID_RE.test(id))notFound();
 const admin=createSupabaseAdminClient();
 const {data:order,error}=await admin.from("orders").select("id,order_number,status,subtotal,delivery_fee,total_amount,currency,created_at,placed_at,delivered_at,cancelled_at,buyer_id,guest_name").eq("id",id).maybeSingle();
 if(error||!order)notFound();
 const [{data:items,error:itemsError},{data:payments,error:paymentsError},{data:receipt}]=await Promise.all([
  admin.from("order_items").select("product_name,variant_label,quantity,unit_price,line_total,shop_id").eq("order_id",id).order("created_at",{ascending:true}),
  admin.from("payments").select("provider,status,amount,currency,provider_reference,paid_at").eq("order_id",id).order("created_at",{ascending:true}),
  admin.from("receipt_documents").select("id,document_number,issued_at").eq("order_id",id).eq("document_type","receipt").maybeSingle()
 ]);
 if(itemsError||paymentsError)throw new Error("Impossible de charger le détail opérationnel de cette commande.");
 const shopIds=[...new Set((items??[]).map(item=>item.shop_id))];
 const {data:shops}=shopIds.length?await admin.from("shops").select("id,name").in("id",shopIds):{data:[]};
 const shopNames=new Map((shops??[]).map(shop=>[shop.id,shop.name]));
 let buyerName=order.guest_name?.trim()||"Client Revant";
 if(order.buyer_id){
  const {data:profile}=await admin.from("profiles").select("display_name,first_name,last_name").eq("id",order.buyer_id).maybeSingle();
  const full=[profile?.first_name,profile?.last_name].filter(Boolean).join(" ").trim();
  buyerName=profile?.display_name?.trim()||full||buyerName;
 }

 return <section className="space-y-5">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><Link href="/admin/commandes" className="text-xs font-semibold text-[var(--sa-accent)] underline underline-offset-2">← Retour aux commandes</Link><h1 className="mt-2 text-xl font-bold">Commande {order.order_number}</h1><p className="mt-1 text-xs text-[var(--sa-muted)]">Créée le {date(order.created_at)}</p></div><span className="rounded-full bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-800">{STATUS_LABEL[order.status]??order.status}</span></div>

  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   <div className="sa-panel rounded-2xl border p-4"><p className="text-xs text-[var(--sa-muted)]">Total commande</p><p className="mt-2 text-lg font-bold">{money(Number(order.total_amount),order.currency)}</p></div>
   <div className="sa-panel rounded-2xl border p-4"><p className="text-xs text-[var(--sa-muted)]">Sous-total</p><p className="mt-2 text-lg font-bold">{money(Number(order.subtotal),order.currency)}</p></div>
   <div className="sa-panel rounded-2xl border p-4"><p className="text-xs text-[var(--sa-muted)]">Livraison</p><p className="mt-2 text-lg font-bold">{money(Number(order.delivery_fee),order.currency)}</p></div>
   <div className="sa-panel rounded-2xl border p-4"><p className="text-xs text-[var(--sa-muted)]">Paiements enregistrés</p><p className="mt-2 text-lg font-bold">{payments?.length??0}</p></div>
  </div>

  <div className="grid gap-4 xl:grid-cols-2">
   <section className="sa-panel rounded-2xl border p-5"><h2 className="text-sm font-bold">Acheteur</h2><p className="mt-3 text-sm">{buyerName}</p><p className="mt-1 text-xs text-[var(--sa-muted)]">{order.buyer_id?"Compte Revant":"Commande invitée"}</p></section>
   <section className="sa-panel rounded-2xl border p-5"><h2 className="text-sm font-bold">Chronologie</h2><dl className="mt-3 grid grid-cols-[130px_1fr] gap-y-2 text-xs"><dt className="text-[var(--sa-muted)]">Créée</dt><dd>{date(order.created_at)}</dd><dt className="text-[var(--sa-muted)]">Passée</dt><dd>{date(order.placed_at)}</dd><dt className="text-[var(--sa-muted)]">Livrée</dt><dd>{date(order.delivered_at)}</dd><dt className="text-[var(--sa-muted)]">Annulée</dt><dd>{date(order.cancelled_at)}</dd></dl></section>
  </div>

  <section className="sa-panel overflow-hidden rounded-2xl border"><div className="border-b border-[var(--sa-border)] p-5"><h2 className="text-sm font-bold">Articles commandés</h2></div>{!items?.length?<p className="p-5 text-sm text-[var(--sa-muted)]">Aucun article associé.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-[var(--sa-bg)] text-xs text-[var(--sa-muted)]"><tr><th className="px-4 py-3">Article</th><th className="px-4 py-3">Boutique</th><th className="px-4 py-3">Qté</th><th className="px-4 py-3">Prix unitaire</th><th className="px-4 py-3">Total</th></tr></thead><tbody>{items.map((item,index)=><tr key={index} className="border-t border-[var(--sa-border)]"><td className="px-4 py-3 font-medium">{item.product_name}{item.variant_label?" · "+item.variant_label:""}</td><td className="px-4 py-3 text-xs">{shopNames.get(item.shop_id)??"—"}</td><td className="px-4 py-3">{item.quantity}</td><td className="px-4 py-3">{money(Number(item.unit_price),order.currency)}</td><td className="px-4 py-3 font-semibold">{money(Number(item.line_total),order.currency)}</td></tr>)}</tbody></table></div>}</section>

  <section className="sa-panel overflow-hidden rounded-2xl border"><div className="border-b border-[var(--sa-border)] p-5"><h2 className="text-sm font-bold">Historique des paiements</h2><p className="mt-1 text-xs text-[var(--sa-muted)]">Le statut de la commande ne remplace jamais la preuve d’un paiement confirmé.</p></div>{!payments?.length?<p className="p-5 text-sm text-[var(--sa-muted)]">Aucun paiement enregistré.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-[var(--sa-bg)] text-xs text-[var(--sa-muted)]"><tr><th className="px-4 py-3">Prestataire</th><th className="px-4 py-3">Statut</th><th className="px-4 py-3">Montant</th><th className="px-4 py-3">Référence</th><th className="px-4 py-3">Payé le</th></tr></thead><tbody>{payments.map((payment,index)=><tr key={index} className="border-t border-[var(--sa-border)]"><td className="px-4 py-3">{payment.provider}</td><td className="px-4 py-3">{payment.status}</td><td className="px-4 py-3 font-semibold">{money(Number(payment.amount),payment.currency)}</td><td className="px-4 py-3 font-mono text-xs">{mask(payment.provider_reference)}</td><td className="px-4 py-3 text-xs">{date(payment.paid_at)}</td></tr>)}</tbody></table></div>}</section>

  <div className="flex flex-wrap gap-2">{receipt?<Link href={`/api/admin/receipts/${receipt.id}/pdf`} className="sa-primary-button">Télécharger le reçu {receipt.document_number}</Link>:<Link href="/admin/documents-financiers" className="sa-outline-button">Vérifier l’éligibilité au reçu</Link>}<Link href="/admin/litiges" className="sa-outline-button">Consulter les litiges</Link></div>
  <p className="text-[11px] leading-relaxed text-[var(--sa-muted)]">Cette fiche est consultative. Les transitions de commande et remboursements restent gérés par leurs workflows sécurisés dédiés ; aucune modification manuelle n’est proposée ici.</p>
 </section>;
}
