"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/server/auth/roles";
import { buildReceiptPdf, type ReceiptSnapshot } from "@/server/admin/receipt-pdf";
import type { Json } from "@/types/database";
import { env } from "@/lib/env";

const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function maskReference(value:string|null){
 if(!value)return null;
 const clean=value.trim();
 return clean.length>4?"••••"+clean.slice(-4):"••••";
}

export async function issueReceiptAction(formData:FormData):Promise<void>{
 const actor=await requireSuperAdmin();
 const orderId=String(formData.get("orderId")??"").trim();
 if(!UUID_RE.test(orderId))throw new Error("Commande invalide.");

 const admin=createSupabaseAdminClient();
 const {data:order,error:orderError}=await admin.from("orders")
  .select("id,order_number,status,subtotal,delivery_fee,total_amount,currency,created_at,buyer_id,guest_name")
  .eq("id",orderId).maybeSingle();
 if(orderError||!order)throw new Error("Commande introuvable.");

 if(order.status==="cancelled"||order.status==="refunded"){
  throw new Error("Un reçu ne peut pas être émis pour une commande annulée ou remboursée.");
 }

 const {data:payments,error:paymentsError}=await admin.from("payments")
  .select("id,provider,status,amount,currency,provider_reference,paid_at")
  .eq("order_id",orderId).eq("status","paid").order("paid_at",{ascending:true});
 if(paymentsError)throw new Error("Impossible de vérifier les paiements de cette commande.");
 if(!payments?.length||payments.some(payment=>!payment.paid_at)){
  throw new Error("Aucun paiement confirmé et horodaté n’est enregistré pour cette commande.");
 }

 const currency=String(order.currency).trim();
 if(payments.some(payment=>String(payment.currency).trim()!==currency)){
  throw new Error("Les devises des paiements ne correspondent pas à celle de la commande.");
 }
 const paidTotal=payments.reduce((sum,payment)=>sum+Number(payment.amount),0);
 if(Math.abs(paidTotal-Number(order.total_amount))>0.01){
  throw new Error("Le total des paiements confirmés ne correspond pas au total de la commande. Aucun reçu n’a été émis.");
 }

 const {data:existing,error:existingError}=await admin.from("receipt_documents")
  .select("id").eq("order_id",orderId).eq("document_type","receipt").maybeSingle();
 if(existingError)throw new Error("Impossible de vérifier si un reçu existe déjà.");
 if(existing)throw new Error("Un reçu a déjà été émis pour cette commande.");

 const {data:items,error:itemsError}=await admin.from("order_items")
  .select("product_name,variant_label,quantity,unit_price,line_total,shop_id")
  .eq("order_id",orderId).order("created_at",{ascending:true});
 if(itemsError||!items?.length)throw new Error("Les articles de cette commande sont introuvables.");

 const shopIds=[...new Set(items.map(item=>item.shop_id))];
 const {data:shops,error:shopsError}=await admin.from("shops").select("id,name").in("id",shopIds);
 if(shopsError)throw new Error("Impossible de charger les boutiques de la commande.");
 const shopNames=new Map((shops??[]).map(shop=>[shop.id,shop.name]));

 let buyerName=order.guest_name?.trim()||"Client Revant";
 if(order.buyer_id){
  const {data:profile}=await admin.from("profiles").select("display_name,first_name,last_name").eq("id",order.buyer_id).maybeSingle();
  const fullName=[profile?.first_name,profile?.last_name].filter(Boolean).join(" ").trim();
  buyerName=profile?.display_name?.trim()||fullName||buyerName;
 }

 const verificationToken=randomBytes(32).toString("base64url");
 const verificationTokenHash=createHash("sha256").update(verificationToken,"utf8").digest("hex");
 const verificationUrl=env.siteUrl()+"/verifier/recu/"+verificationToken;

 const snapshot:ReceiptSnapshot={
  buyerName,
  orderNumber:order.order_number,
  orderCreatedAt:order.created_at,
  currency,
  subtotal:Number(order.subtotal),
  deliveryFee:Number(order.delivery_fee),
  total:Number(order.total_amount),
  verificationUrl,
  items:items.map(item=>({
   productName:item.product_name,
   variantLabel:item.variant_label,
   shopName:shopNames.get(item.shop_id)??null,
   quantity:Number(item.quantity),
   unitPrice:Number(item.unit_price),
   lineTotal:Number(item.line_total)
  })),
  payments:payments.map(payment=>({
   provider:payment.provider,
   paidAt:payment.paid_at,
   maskedReference:maskReference(payment.provider_reference),
   amount:Number(payment.amount)
  })),
  note:"Ce reçu confirme les paiements marqués payés dans le registre Revant. Il ne constitue pas une facture fiscale."
 };

 const {data:document,error:documentError}=await admin.from("receipt_documents").insert({
  order_id:orderId,
  document_type:"receipt",
  document_number:"",
  document_snapshot:snapshot as unknown as Json,
  verification_token_hash:verificationTokenHash
 }).select("id,document_number,issued_at").single();

 if(documentError||!document)throw new Error("Impossible d’émettre le reçu. Vérifie qu’aucun reçu n’a été créé entre-temps.");

 const pdf=buildReceiptPdf(snapshot,document.document_number,document.issued_at);
 const {error:storageError}=await admin.storage.from("receipts").upload(
  document.id+".pdf",pdf,{contentType:"application/pdf",upsert:false}
 );

 const {error:auditError}=await admin.from("admin_actions").insert({
  admin_id:actor.id,
  action:"create",
  target_type:"receipt_document",
  target_id:document.id,
  reason:"Émission d’un reçu de paiement Revant",
  metadata:{
   order_number:order.order_number,
   document_number:document.document_number,
   amount:Number(order.total_amount),
   currency,
   pdf_stored:!storageError,
   public_verification_enabled:true
  }
 });
 if(auditError)throw new Error("Le reçu a été créé, mais la journalisation administrative n’a pas pu être confirmée. Consulte le registre avant toute nouvelle tentative.");

 revalidatePath("/admin/documents-financiers");
}
