import LastPushReceipt from "@/components/notifications/LastPushReceipt";
import { describePushTest } from "@/lib/push-readiness.mjs";
import { getCurrentUser } from "@/server/auth/session";
import { redirect } from "next/navigation";
import { driverNotification } from "@/lib/delivery-notification.mjs";
import Image from "next/image";
import Link from "next/link";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { hasPermission,getCurrentUserRoles } from "@/server/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { decryptDeliveryCode } from "@/server/delivery/code-crypto.mjs";
import { MarkAllNotificationsReadButton,MarkNotificationReadButton } from "./NotificationActions";
import NotificationPreferences from "@/components/native/NotificationPreferences";
import NotificationOfflineCache,{type OfflineNotificationItem} from "@/components/notifications/NotificationOfflineCache";
import NotificationRealtimeSync from "@/components/notifications/NotificationRealtimeSync";

const TYPE_LABEL:Record<string,string>={order:"Commande",payment:"Paiement",payout:"Retrait vendeur",message:"Message",delivery:"Livraison",promotion:"Promotion",security:"Sécurité",system:"Information"};
const CATEGORY_LABEL:Record<string,string>={orders:"Commande",payments:"Paiement",payouts:"Retrait",messages:"Message",deliveries:"Livraison",promotions:"Promotion",security:"Sécurité",system:"Information",shop_updates:"Boutique",team_tasks:"Équipe",support:"Support",kyc:"Vérification",referrals:"Parrainage",delivery_assignments:"Mission de livraison",delivery_pickups:"Collecte",delivery_completed:"Livraison terminée",delivery_issues:"Incident de livraison"};
function safeImage(value:unknown){if(typeof value!=="string")return null;try{const u=new URL(value),base=process.env.NEXT_PUBLIC_SUPABASE_URL?new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin:"";return u.protocol==="https:"&&u.origin===base&&u.pathname.startsWith("/storage/v1/object/public/notification-media/")?u.toString():null;}catch{return null;}}
function safePath(value:unknown){if(typeof value!=="string"||!value.startsWith("/")||value.startsWith("//")||value.includes("\\"))return null;try{const u=new URL(value,"https://revant.invalid");return u.origin==="https://revant.invalid"?u.pathname+u.search+u.hash:null;}catch{return null;}}
export default async function NotificationsPage(){
 if (!(await getCurrentUser())) redirect("/connexion?intent=alerts");
 const appleReady = Boolean(process.env.NOTIFICATION_WEBHOOK_SECRET && process.env.APNS_TEAM_ID && process.env.APNS_KEY_ID && process.env.APNS_PRIVATE_KEY);
 const user=await requireUserWithLegalConsent();const [canManageSupport,roles]=await Promise.all([hasPermission("support.manage"),getCurrentUserRoles()]);
 const supabase=await createSupabaseServerClient();const [{data:driverProfile},{data,error}]=await Promise.all([supabase.from("drivers").select("id").eq("user_id",user.id).eq("status","active").maybeSingle(),supabase.from("notifications").select("id,type,title,body,data,read_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100)]);
 const notifications=data??[];const unreadCount=notifications.filter(item=>!item.read_at).length;
 const deliverySecret=process.env.DELIVERY_CODE_ENCRYPTION_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 const display=notifications.map(item=>{
  const payload=item.data&&typeof item.data==="object"&&!Array.isArray(item.data)?item.data as Record<string,unknown>:{};
  let deliveryCode:string|null=null;if(payload.kind==="delivery_code"&&typeof payload.code_ciphertext==="string"&&deliverySecret){try{deliveryCode=decryptDeliveryCode(payload.code_ciphertext,deliverySecret);}catch{deliveryCode=null;}}
  const mission=driverNotification(payload,driverProfile?.id);
  const category=typeof payload.category==="string"?payload.category:mission?"delivery_assignments":null;
  const ticketId=typeof payload.support_ticket_id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.support_ticket_id)?payload.support_ticket_id:null;
  const ticketHref=ticketId?(canManageSupport?"/admin/support/"+ticketId:"/compte/support/"+ticketId):null;
  const imageUrl=safeImage(payload.image_url);const accentColor=typeof payload.accent_color==="string"&&/^#[0-9A-Fa-f]{6}$/.test(payload.accent_color)?payload.accent_color:"#F46A18";
  const test = item.type === "system" && payload.kind === "push_test";
  const actionUrl=test ? null : ticketHref??safePath(payload.action_url)??mission;
  const deliveryOrder=deliveryCode&&typeof payload.order_id==="string"?payload.order_id:null;
  const deliveryNumber=deliveryCode&&typeof payload.order_number==="string"?payload.order_number:null;
  const actionLabel=typeof payload.action_label==="string"?payload.action_label.slice(0,32):mission?"Voir mes missions":null;
  return {...item,test,receipt:test ? describePushTest(payload.push_result) : null,deliveryCode,deliveryOrder,deliveryNumber,ticketId,ticketHref,imageUrl,accentColor,actionUrl,actionLabel,category,cacheable:payload.kind!=="delivery_code"};
 });
 const latestTest = display.find(item=>item.test);
 const offlineItems:OfflineNotificationItem[]=display.filter(item=>item.cacheable).map(item=>({id:item.id,type:item.type,category:item.category,title:item.title,body:item.type==="message"?"Une nouvelle activité est disponible. Connecte-toi pour consulter le détail.":item.body,createdAt:item.created_at,readAt:item.read_at,imageUrl:item.imageUrl,accentColor:item.accentColor,actionLabel:item.actionLabel,actionUrl:item.actionUrl}));
 const isDriver=Boolean(driverProfile),rolesBuyer=roles.includes("buyer"),rolesSeller=roles.includes("seller"),rolesTeam=roles.some(r=>["super_admin","admin","moderator","finance_admin","support_admin","kyc_admin","catalog_admin","associate"].includes(r));
 const audienceLabel=[rolesBuyer?"achats":null,rolesSeller?"ventes et boutique":null,rolesTeam?"activités de l’équipe":null,isDriver?"missions de livraison":null].filter(Boolean).join(" · ")||"activité du compte";
 return <div className="revant-notifications-page min-h-screen bg-brand-bg px-4 py-8 flex justify-center"><div className="revant-notifications-layout w-full max-w-4xl space-y-5">
  <NotificationRealtimeSync userId={user.id}/>{!error&&<NotificationOfflineCache userId={user.id} notifications={offlineItems}/>}
  <Link href="/compte" className="text-sm underline text-brand-text/60">← Mon compte</Link>
  <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-brand-accent">Centre personnel</p><h1 className="mt-1 text-2xl font-black text-brand-text">Notifications</h1><p className="mt-1 text-sm text-brand-text/60">{audienceLabel.charAt(0).toUpperCase() + audienceLabel.slice(1)}</p></div><span className="rounded-full bg-brand-surface px-3 py-1.5 text-xs font-semibold text-brand-text/70">{error?"—":unreadCount+" non lue"+(unreadCount>1?"s":"")}</span></header>
  <NotificationPreferences roles={roles} isDriver={isDriver} appleReady={appleReady} />
  {unreadCount>0&&<div className="flex justify-end"><MarkAllNotificationsReadButton/></div>}
  {error?<p className="rounded-xl bg-brand-surface p-4 text-sm text-red-700">Impossible de charger les notifications pour le moment.</p>:display.length===0?<p className="rounded-2xl bg-brand-surface p-6 text-center text-sm text-brand-text/55">Tu n’as aucune notification pour le moment.</p>:<div className="space-y-3">{display.map(item=><article key={item.id} style={{borderLeftColor:item.read_at?"transparent":item.accentColor}} className="revant-notification-card rounded-2xl border border-brand-border border-l-4 bg-brand-surface p-4 shadow-sm">
   <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[10px] font-semibold uppercase tracking-wide text-brand-text/45">{(item.category&&CATEGORY_LABEL[item.category])??TYPE_LABEL[item.type]??item.type}</p><h2 className="mt-1 text-sm font-bold text-brand-text">{item.title}</h2></div>{!item.read_at&&<span className="rounded-full px-2 py-1 text-[10px] font-bold" style={{backgroundColor:item.accentColor+"1A",color:item.accentColor}}>Nouveau</span>}</div>
   {item.imageUrl&&<Image src={item.imageUrl} alt="" width={900} height={420} unoptimized className="mt-3 max-h-52 w-full rounded-xl object-cover"/>}
   {latestTest?.id===item.id ? <LastPushReceipt id={item.id} result={item.receipt}/> : item.body&&<p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-brand-text/80">{item.body}</p>}
   {item.deliveryCode&&<div id={item.deliveryOrder?"remise-"+item.deliveryOrder:undefined} className="scroll-mt-28 target:ring-2 target:ring-brand-accent mt-3 rounded-xl bg-[var(--brand-accent)]/5 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-[var(--brand-accent)]">Code de remise{item.deliveryNumber?" · "+item.deliveryNumber:""}</p><p className="mt-1 text-xl font-black tracking-[0.25em]">{item.deliveryCode}</p><p className="mt-1 text-xs text-brand-text/60">À communiquer au livreur uniquement au moment de la remise physique.</p></div>}
   {item.actionUrl&&<Link href={item.actionUrl} style={{backgroundColor:item.accentColor}} className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2.5 text-xs font-bold text-white transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent">{item.actionLabel || "Ouvrir"}</Link>}
   <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><time className="text-[11px] text-brand-text/45">{new Date(item.created_at).toLocaleString("fr-FR")}</time>{!item.read_at&&<MarkNotificationReadButton notificationId={item.id}/>}</div>
  </article>)}</div>}
 </div></div>;
}
