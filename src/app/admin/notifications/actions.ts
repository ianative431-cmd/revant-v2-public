"use server";
import { messageAccess } from "@/server/admin/broadcast-access";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin, type AppRole } from "@/server/auth/roles";
import { checkRateLimit } from "@/server/security/rate-limit";

export type NotificationCampaignState={error:string|null;success?:boolean;message?:string;recipientCount?:number};
class CampaignError extends Error {}
const TEAM_ROLES=["super_admin","admin","moderator","finance_admin","support_admin","kyc_admin","catalog_admin","associate"] as const;
function imageExtension(file:File,bytes:Buffer):"jpg"|"png"|"webp"|"gif"{
 if(file.type==="image/jpeg"&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return "jpg";
 if(file.type==="image/png"&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return "png";
 if(file.type==="image/webp"&&bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP")return "webp";
 if(file.type==="image/gif"&&(bytes.toString("ascii",0,6)==="GIF87a"||bytes.toString("ascii",0,6)==="GIF89a"))return "gif";
 throw new CampaignError("Format d’image invalide. Utilise JPG, PNG, WebP ou GIF.");
}
function internalUrl(value:string){if(!value)return null;if(!value.startsWith("/")||value.startsWith("//")||value.includes("\\"))throw new CampaignError("Le lien d’action doit être une adresse interne à Revant.");const parsed=new URL(value,"https://revant.invalid");if(parsed.origin!=="https://revant.invalid")throw new CampaignError("Lien d’action non autorisé.");return parsed.pathname+parsed.search+parsed.hash;}
async function activeProfileIds(admin:ReturnType<typeof createSupabaseAdminClient>){
 const ids: string[] = [];
 let cursor = "";
 // Keyset pagination also works when PostgREST caps the page below 1,000 rows.
 for (;;) {
  let query = admin.from("profiles").select("id").eq("is_suspended",false).order("id").limit(1000);
  if (cursor) query = query.gt("id",cursor);
  const {data,error} = await query;
  if (error || !data) throw new CampaignError("Impossible de charger les comptes actifs.");
  if (!data.length) break;
  const last = data[data.length - 1].id;
  if (last <= cursor) throw new CampaignError("Impossible de confirmer la liste des destinataires.");
  cursor = last;
  ids.push(...data.map(row => row.id));
  if (ids.length > 100000) throw new CampaignError("La liste des destinataires dépasse la limite de sécurité.");
 }
 return ids;
}
export async function sendNotificationCampaignAction(_previous:NotificationCampaignState,formData:FormData):Promise<NotificationCampaignState>{
 const actor=await requireSuperAdmin();
 return dispatchCampaign(actor, formData, false);
}

export async function sendDirectMessageAction(
  _previous: NotificationCampaignState,
  form: FormData,
): Promise<NotificationCampaignState> {
  const { actor, canSend } = await messageAccess();
  if (!canSend) return { error: "Tu ne disposes pas du droit de diffusion." };
  const category = form.get("category");
  if (category !== "message" && category !== "promotion") return { error: "Choisis un type de message." };
  if (form.get("confirmDispatch") !== "yes") return { error: "Confirme les destinataires avant l’envoi." };
  // Keep the administrative studio's targeting, links and media inaccessible to this action.
  const fixed = new FormData();
  for (const field of ["title", "body", "requestId", "confirmDispatch"]) {
    const value = form.get(field);
    if (typeof value !== "string") return { error: "Message incomplet." };
    fixed.set(field, value);
  }
  fixed.set("audience", "all");
  fixed.set("notificationType", category);
  fixed.set("actionUrl", "/messages/revant");
  fixed.set("actionLabel", "Lire dans Messages");
  fixed.set("accentColor", "#20533E");
  const result = await dispatchCampaign(actor, fixed, true);
  revalidatePath("/admin/messages");
  revalidatePath("/messages");
  revalidatePath("/messages/revant");
  return result;
}

async function dispatchCampaign(
  actor: { id: string },
  formData: FormData,
  direct: boolean,
): Promise<NotificationCampaignState> {
 try{
  const title=String(formData.get("title")??"").trim(),body=String(formData.get("body")??"").trim();
  const audience=String(formData.get("audience")??"all");
  const notificationTypeRaw=String(formData.get("notificationType")??"system");
  if(notificationTypeRaw!=="system"&&notificationTypeRaw!=="promotion"&&!(direct&&notificationTypeRaw==="message"))throw new CampaignError("Type de notification invalide.");
  const notificationType = notificationTypeRaw;
  const accentColor=String(formData.get("accentColor")??"#F46A18"),actionLabel=String(formData.get("actionLabel")??"").trim();
  const actionUrl=internalUrl(String(formData.get("actionUrl")??"").trim());
  if(title.length<3||title.length>90)throw new CampaignError("Le titre doit contenir entre 3 et 90 caractères.");
  if(body.length<3||body.length>360)throw new CampaignError("Le message doit contenir entre 3 et 360 caractères.");
  if(!["all","buyers","sellers","drivers","team"].includes(audience))throw new CampaignError("Audience invalide.");
  if(!/^#[0-9A-Fa-f]{6}$/.test(accentColor))throw new CampaignError("Couleur invalide.");
  if(formData.get("confirmDispatch")!=="yes")throw new CampaignError("Confirme la diffusion avant l’envoi.");
  if (!direct && actionUrl && new URL(actionUrl, "https://revant.invalid").pathname === "/messages/revant") {
    throw new CampaignError("Utilise la messagerie pour envoyer une annonce dans le fil officiel.");
  }
  if(actionUrl){
   const pathname=new URL(actionUrl,"https://revant.invalid").pathname;
   const administrative=/^\/(?:admin(?:-connexion|-invitation)?|super-admin-connexion|revant-gestion|revant-maitre|api)(?:\/|$)/i;
   if(administrative.test(pathname))throw new CampaignError("Les notifications publiques ne peuvent pas pointer vers un espace administratif.");
  }
  if(actionLabel.length>32||(Boolean(actionLabel)!==Boolean(actionUrl)))throw new CampaignError("Le bouton d’action doit avoir un libellé et un lien.");
  const campaignId=String(formData.get("requestId")??"");
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(campaignId))throw new CampaignError("Identifiant de diffusion invalide. Recharge le studio.");
  const admin=createSupabaseAdminClient();
  const {data:existing,error:lookupError}=await admin.from("notification_campaigns").select("status,recipient_count,title,body,notification_type,action_url").eq("id",campaignId).eq("created_by",actor.id).maybeSingle();
  if(lookupError)throw new CampaignError("Impossible de vérifier le registre de diffusion.");
  if (existing && direct && (
    existing.action_url !== actionUrl || existing.title !== title ||
    existing.body !== body || existing.notification_type !== notificationType
  )) {
    return {error:null, success:false, message:"Un autre envoi utilise déjà cette référence. Ouvre un nouveau message pour continuer."};
  }
  if(existing)return {error:null,success:existing.status==="sent",recipientCount:existing.recipient_count,message:"Cette diffusion est déjà enregistrée. Aucun nouvel envoi n’a été effectué. Consulte son état dans l’historique."};
  if(!(await checkRateLimit("signal-campaign:"+actor.id,3,60)))throw new CampaignError("Limite de diffusion atteinte. Consulte l’historique avant un nouvel envoi.");
  const profiles=await activeProfileIds(admin);
  if(!profiles.length)throw new CampaignError("Aucun compte actif à notifier.");
  let recipients=profiles;
  if(audience!=="all"){
   const roleMap=new Map<string,Set<AppRole>>();
   for(let i=0;i<profiles.length;i+=500){
    const chunk=profiles.slice(i,i+500);
    const {data,error}=await admin.from("user_roles").select("user_id,role").in("user_id",chunk);
    if(error)throw new CampaignError("Impossible de déterminer les rôles des destinataires.");
    for(const row of data??[]){const set=roleMap.get(row.user_id)??new Set<AppRole>();set.add(row.role);roleMap.set(row.user_id,set);}
   }
   if(audience==="buyers"){
    recipients=profiles.filter(id=>!roleMap.has(id)||roleMap.get(id)?.has("buyer"));
   }else if(audience==="sellers"){
    recipients=profiles.filter(id=>roleMap.get(id)?.has("seller")??false);
   }else if(audience==="drivers"){
    const {data:drivers,error:driversError}=await admin.from("drivers").select("user_id").eq("status","active").not("user_id","is",null);
    if(driversError)throw new CampaignError("Impossible de charger les livreurs actifs.");
    const driverIds=new Set((drivers??[]).map(row=>row.user_id).filter((id):id is string=>Boolean(id)));
    recipients=profiles.filter(id=>driverIds.has(id));
   }else{
    recipients=profiles.filter(id=>[...(roleMap.get(id)??[])].some(role=>TEAM_ROLES.includes(role as typeof TEAM_ROLES[number])));
   }
  }
  // Commercial messages require an explicit opt-in, including in-app delivery.
  // A missing preference or a failed lookup must never authorize a promotion.
  if(notificationType==="promotion"){
   const optedIn=new Set<string>();
   for(let i=0;i<recipients.length;i+=100){
    const {data,error}=await admin.from("user_notification_preferences").select("user_id").in("user_id",recipients.slice(i,i+100)).eq("promotions",true);
    if(error)throw new CampaignError("Impossible de vérifier les autorisations de notifications commerciales.");
    for(const row of data??[])optedIn.add(row.user_id);
   }
   recipients=recipients.filter(id=>optedIn.has(id));
  }
  if(!recipients.length)throw new CampaignError("Aucun compte actif et autorisé ne correspond à cette audience.");
  const file=formData.get("image");let imageUrl:string|null=null;let imagePath:string|null=null;
  if(file instanceof File&&file.size>0){
   if(file.size>5*1024*1024)throw new CampaignError("L’image ne doit pas dépasser 5 Mo.");
   const bytes=Buffer.from(await file.arrayBuffer());const ext=imageExtension(file,bytes);imagePath="campaigns/"+randomUUID()+"."+ext;
   const {error:uploadError}=await admin.storage.from("notification-media").upload(imagePath,bytes,{contentType:file.type,cacheControl:"31536000",upsert:false});
   if(uploadError)throw new CampaignError("Impossible de téléverser l’image de la notification.");
   imageUrl=admin.storage.from("notification-media").getPublicUrl(imagePath).data.publicUrl;
  }
  const {data:campaign,error:campaignError}=await admin.from("notification_campaigns").insert({
   id:campaignId,created_by:actor.id,title,body,notification_type:notificationType,audience,image_url:imageUrl,accent_color:accentColor,
   action_label:actionLabel||null,action_url:actionUrl,status:"sending"
  }).select("id").single();
  if(campaignError||!campaign){if(imagePath)await admin.storage.from("notification-media").remove([imagePath]);if(campaignError?.code==="23505")return {error:null,success:false,message:"Cette diffusion est déjà enregistrée. Aucun nouvel envoi n’a été effectué."};throw new CampaignError("Impossible d’enregistrer la campagne.");}
  const {error:auditError}=await admin.from("admin_actions").insert({
   admin_id:actor.id,action:"create",target_type:"notification_campaign",target_id:campaign.id,
   reason:direct?"Message collectif Revant":"Diffusion de notification Revant",metadata:{audience,notification_type:notificationType,...(direct?{channel:"messages"}:{title}),recipient_count:recipients.length,has_image:Boolean(imageUrl),accent_color:accentColor}
  });
  if(auditError){await admin.from("notification_campaigns").update({status:"failed"}).eq("id",campaign.id);if(imagePath)await admin.storage.from("notification-media").remove([imagePath]);throw new CampaignError("Journalisation administrative impossible : aucune notification n’a été diffusée.");}
  let inserted=0;
  for(let i=0;i<recipients.length;i+=250){
   const batch=recipients.slice(i,i+250).map(userId=>({
    user_id:userId,type:notificationType as "system" | "promotion" | "message",title,body,
    data:{kind:direct?"revant_direct":"admin_campaign",campaign_id:campaign.id,audience,image_url:imageUrl,accent_color:accentColor,action_label:actionLabel||null,action_url:actionUrl}
   }));
   const {error}=await admin.from("notifications").insert(batch);
   if(error){await admin.from("notification_campaigns").update({status:inserted?"partial":"failed",recipient_count:inserted,sent_at:new Date().toISOString()}).eq("id",campaign.id);revalidatePath("/admin/notifications");return {error:null,success:false,recipientCount:inserted,message:"Diffusion partielle : "+inserted+" notification(s) créée(s) sur "+recipients.length+". Vérifie le registre avant de recommencer."};}
   inserted+=batch.length;
  }
  const {error:updateError}=await admin.from("notification_campaigns").update({status:"sent",recipient_count:inserted,sent_at:new Date().toISOString()}).eq("id",campaign.id);
  revalidatePath("/admin/notifications");revalidatePath("/compte/notifications");
  if(updateError)return {error:null,success:true,recipientCount:inserted,message:"Notifications créées pour "+inserted+" comptes. Le registre de campagne doit être actualisé."};
  if (direct) return {
    error: null, success: true, recipientCount: inserted,
    message: "Message déposé dans " + inserted.toLocaleString("fr-FR") + (inserted === 1 ? " boîte de réception." : " boîtes de réception."),
  };
  return {error:null,success:true,recipientCount:inserted,message:"Diffusion créée pour "+inserted+" comptes actifs. Les alertes push sont déclenchées pour les appareils enregistrés et autorisés, selon les services configurés."};
 }catch(error){return {error:error instanceof CampaignError?error.message:"Envoi non confirmé. Consulte l’historique avant de réessayer."};}
}
