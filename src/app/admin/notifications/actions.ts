"use server";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/server/auth/roles";
import { sendApplePushAlertToUser } from "@/server/services/notifications/apple-live-activity";

export type NotificationCampaignState={error:string|null;success?:boolean;message?:string;recipientCount?:number};
const TEAM_ROLES=["super_admin","admin","moderator","finance_admin","support_admin","kyc_admin","catalog_admin","associate"] as const;
function imageExtension(file:File,bytes:Buffer):"jpg"|"png"|"webp"|"gif"{
 if(file.type==="image/jpeg"&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return "jpg";
 if(file.type==="image/png"&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return "png";
 if(file.type==="image/webp"&&bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP")return "webp";
 if(file.type==="image/gif"&&(bytes.toString("ascii",0,6)==="GIF87a"||bytes.toString("ascii",0,6)==="GIF89a"))return "gif";
 throw new Error("Format d’image invalide. Utilise JPG, PNG, WebP ou GIF.");
}
function internalUrl(value:string){if(!value)return null;if(!value.startsWith("/")||value.startsWith("//")||value.includes("\\"))throw new Error("Le lien d’action doit être une adresse interne à Revant.");const parsed=new URL(value,"https://revant.invalid");if(parsed.origin!=="https://revant.invalid")throw new Error("Lien d’action non autorisé.");return parsed.pathname+parsed.search+parsed.hash;}
async function activeProfileIds(admin:ReturnType<typeof createSupabaseAdminClient>){
 const ids:string[]=[];let offset=0;
 while(true){const {data,error}=await admin.from("profiles").select("id").eq("is_suspended",false).order("id").range(offset,offset+999);if(error)throw new Error("Impossible de charger les comptes actifs.");const rows=data??[];ids.push(...rows.map(row=>row.id));if(rows.length<1000)break;offset+=1000;if(offset>100000)throw new Error("La liste des destinataires dépasse la limite de sécurité.");}
 return ids;
}
export async function sendNotificationCampaignAction(_previous:NotificationCampaignState,formData:FormData):Promise<NotificationCampaignState>{
 const actor=await requireSuperAdmin();
 try{
  const title=String(formData.get("title")??"").trim(),body=String(formData.get("body")??"").trim();
  const audience=String(formData.get("audience")??"all"),notificationType=String(formData.get("notificationType")??"system");
  const accentColor=String(formData.get("accentColor")??"#F46A18"),actionLabel=String(formData.get("actionLabel")??"").trim();
  const actionUrl=internalUrl(String(formData.get("actionUrl")??"").trim());
  if(title.length<3||title.length>90)throw new Error("Le titre doit contenir entre 3 et 90 caractères.");
  if(body.length<3||body.length>360)throw new Error("Le message doit contenir entre 3 et 360 caractères.");
  if(!["all","buyers","sellers","team"].includes(audience))throw new Error("Audience invalide.");
  if(notificationType!=="system"&&notificationType!=="promotion")throw new Error("Type de notification invalide.");
  if(!/^#[0-9A-Fa-f]{6}$/.test(accentColor))throw new Error("Couleur invalide.");
  if(actionLabel.length>32||(Boolean(actionLabel)!==Boolean(actionUrl)))throw new Error("Le bouton d’action doit avoir un libellé et un lien.");
  const admin=createSupabaseAdminClient();
  const profiles=await activeProfileIds(admin);
  if(!profiles.length)throw new Error("Aucun compte actif à notifier.");
  let recipients=profiles;
  if(audience!=="all"){
   const roleFilter=audience==="buyers"?["buyer"]:audience==="sellers"?["seller"]:[...TEAM_ROLES];
   const matches:string[]=[];
   for(let i=0;i<profiles.length;i+=500){const chunk=profiles.slice(i,i+500);const {data,error}=await admin.from("user_roles").select("user_id,role").in("user_id",chunk).in("role",roleFilter);if(error)throw new Error("Impossible de déterminer les rôles des destinataires.");matches.push(...(data??[]).map(row=>row.user_id));}
   const wanted=new Set(matches);recipients=profiles.filter(id=>wanted.has(id));
  }
  if(!recipients.length)throw new Error("Aucun compte actif ne correspond à cette audience.");
  const file=formData.get("image");let imageUrl:string|null=null;let imagePath:string|null=null;
  if(file instanceof File&&file.size>0){
   if(file.size>5*1024*1024)throw new Error("L’image ne doit pas dépasser 5 Mo.");
   const bytes=Buffer.from(await file.arrayBuffer());const ext=imageExtension(file,bytes);imagePath="campaigns/"+randomUUID()+"."+ext;
   const {error:uploadError}=await admin.storage.from("notification-media").upload(imagePath,bytes,{contentType:file.type,cacheControl:"31536000",upsert:false});
   if(uploadError)throw new Error("Impossible de téléverser l’image de la notification.");
   imageUrl=admin.storage.from("notification-media").getPublicUrl(imagePath).data.publicUrl;
  }
  const {data:campaign,error:campaignError}=await admin.from("notification_campaigns").insert({
   created_by:actor.id,title,body,notification_type:notificationType,audience,image_url:imageUrl,accent_color:accentColor,
   action_label:actionLabel||null,action_url:actionUrl,status:"sending"
  }).select("id").single();
  if(campaignError||!campaign){if(imagePath)await admin.storage.from("notification-media").remove([imagePath]);throw new Error("Impossible d’enregistrer la campagne.");}
  const {error:auditError}=await admin.from("admin_actions").insert({
   admin_id:actor.id,action:"create",target_type:"notification_campaign",target_id:campaign.id,
   reason:"Diffusion de notification Revant",metadata:{audience,notification_type:notificationType,title,recipient_count:recipients.length,has_image:Boolean(imageUrl),accent_color:accentColor}
  });
  if(auditError){await admin.from("notification_campaigns").update({status:"failed"}).eq("id",campaign.id);if(imagePath)await admin.storage.from("notification-media").remove([imagePath]);throw new Error("Journalisation administrative impossible : aucune notification n’a été diffusée.");}
  let inserted=0;
  for(let i=0;i<recipients.length;i+=250){
   const batch=recipients.slice(i,i+250).map(userId=>({
    user_id:userId,type:notificationType,title,body,
    data:{kind:"admin_campaign",campaign_id:campaign.id,audience,image_url:imageUrl,accent_color:accentColor,action_label:actionLabel||null,action_url:actionUrl}
   }));
   const {error}=await admin.from("notifications").insert(batch);
   if(error){await admin.from("notification_campaigns").update({status:inserted?"partial":"failed",recipient_count:inserted,sent_at:new Date().toISOString()}).eq("id",campaign.id);revalidatePath("/admin/notifications");return {error:null,success:false,recipientCount:inserted,message:"Diffusion partielle : "+inserted+" notification(s) créée(s) sur "+recipients.length+". Vérifie le registre avant de recommencer."};}
   inserted+=batch.length;
  }
  // Native iOS devices receive the same campaign through APNs when the Apple credentials are configured.
  const appleRecipients=new Set<string>();
  for(let i=0;i<recipients.length;i+=500){
   const {data:tokens}=await admin.from("user_push_tokens").select("user_id").in("user_id",recipients.slice(i,i+500));
   for(const token of tokens??[])appleRecipients.add(token.user_id);
  }
  const appleIds=[...appleRecipients];
  for(let i=0;i<appleIds.length;i+=20){
   await Promise.all(appleIds.slice(i,i+20).map(userId=>sendApplePushAlertToUser(
    userId,
    notificationType==="promotion"?"promotions":"system",
    title,
    body,
    {url:actionUrl??"/compte/notifications",campaignId:campaign.id,accentColor,...(imageUrl?{imageUrl}:{}),...(actionLabel?{actionLabel}:{})}
   )));
  }
  const {error:updateError}=await admin.from("notification_campaigns").update({status:"sent",recipient_count:inserted,sent_at:new Date().toISOString()}).eq("id",campaign.id);
  revalidatePath("/admin/notifications");revalidatePath("/compte/notifications");
  if(updateError)return {error:null,success:true,recipientCount:inserted,message:"Notifications créées pour "+inserted+" comptes. Le registre de campagne doit être actualisé."};
  return {error:null,success:true,recipientCount:inserted,message:"Diffusion créée pour "+inserted+" comptes actifs. Les notifications push sont envoyées aux appareils autorisés."};
 }catch(error){return {error:error instanceof Error?error.message:"Impossible de créer la diffusion."};}
}
