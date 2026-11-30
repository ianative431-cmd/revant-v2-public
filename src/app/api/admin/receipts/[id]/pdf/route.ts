import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/server/auth/roles";
import { buildReceiptPdf, type ReceiptSnapshot } from "@/server/admin/receipt-pdf";

export const runtime="nodejs";
export const dynamic="force-dynamic";

const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 await requirePermission("finance.view");
 const {id}=await params;
 if(!UUID_RE.test(id))return new Response("Document introuvable.",{status:404});

 const admin=createSupabaseAdminClient();
 const {data:document,error}=await admin.from("receipt_documents")
  .select("id,document_number,document_snapshot,issued_at")
  .eq("id",id).maybeSingle();
 if(error||!document)return new Response("Document introuvable.",{status:404});

 const path=document.id+".pdf";
 const {data:storedPdf}=await admin.storage.from("receipts").download(path);
 let pdfBytes:Uint8Array;
 if(storedPdf){
  pdfBytes=new Uint8Array(await storedPdf.arrayBuffer());
 }else{
  const snapshot=document.document_snapshot as unknown as ReceiptSnapshot;
  const generated=buildReceiptPdf(snapshot,document.document_number,document.issued_at);
  pdfBytes=new Uint8Array(generated);
  await admin.storage.from("receipts").upload(path,generated,{contentType:"application/pdf",upsert:true});
 }

 const filename=document.document_number.replace(/[^a-zA-Z0-9._-]/g,"_")+".pdf";
 const body=new ArrayBuffer(pdfBytes.byteLength);
 new Uint8Array(body).set(pdfBytes);
 return new Response(body,{
  status:200,
  headers:{
   "Content-Type":"application/pdf",
   "Content-Disposition":`attachment; filename="${filename}"`,
   "Cache-Control":"private, no-store, max-age=0",
   "X-Content-Type-Options":"nosniff"
  }
 });
}
