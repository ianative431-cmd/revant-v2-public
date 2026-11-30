import Image from "next/image";
import { requireSuperAdmin } from "@/server/auth/roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import NotificationCampaignComposer from "./NotificationCampaignComposer";
export const dynamic="force-dynamic";
function date(value:string){return new Date(value).toLocaleString("fr-FR",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Niamey"});}
const audienceLabel:Record<string,string>={all:"Tous",buyers:"Acheteurs",sellers:"Vendeurs",team:"Équipe"};
export default async function AdminNotificationsPage(){
 await requireSuperAdmin();const admin=createSupabaseAdminClient();
 const [vapidResponse,secretResult,webCount,expoCount,apnsCount]=await Promise.all([
  fetch((process.env.NEXT_PUBLIC_SUPABASE_URL??"").replace(/\/$/,"")+"/functions/v1/dispatch-user-notification",{cache:"no-store",signal:AbortSignal.timeout(8000)}).catch(()=>null),
  admin.rpc("get_notification_push_secrets"),
  admin.from("web_push_subscriptions").select("id",{count:"exact",head:true}),
  admin.from("device_push_tokens").select("id",{count:"exact",head:true}).eq("provider","expo").eq("is_active",true),
  admin.from("user_push_tokens").select("token",{count:"exact",head:true})
 ]);
 const vapidPayload=vapidResponse?.ok?await vapidResponse.json().catch(()=>({})):({});
 const secretPayload=secretResult.data as Record<string,unknown>|null;
 const webhookSecretReady=typeof secretPayload?.revant_notification_push_secret==="string"&&secretPayload.revant_notification_push_secret.length>32;
 const pushChannels={webPush:Boolean(vapidPayload.publicKey&&webhookSecretReady),webCount:webCount.count??0,expoCount:expoCount.count??0,apnsCount:apnsCount.count??0,apns:Boolean(process.env.APNS_TEAM_ID&&process.env.APNS_KEY_ID&&process.env.APNS_PRIVATE_KEY),apnsEnvironment:process.env.APNS_ENVIRONMENT==="production"?"Production":"Sandbox par défaut"};
 const {data:campaigns,error}=await admin.from("notification_campaigns").select("id,title,audience,notification_type,image_url,accent_color,status,recipient_count,created_at").order("created_at",{ascending:false}).limit(40);
 return <section className="space-y-6">
  <header className="sa-page-heading"><p className="text-xs font-bold uppercase tracking-wider text-[var(--sa-accent)]">Communication</p><h1>Studio de notifications</h1><p>Prépare des messages visuels et diffuse-les à tous les utilisateurs, aux acheteurs, aux vendeurs ou à l’équipe. Chaque personne reçoit le message dans sa propre boîte.</p></header>
  <section className="grid gap-3 sm:grid-cols-3"><div className="sa-panel rounded-xl border p-4"><p className="text-xs font-semibold text-[var(--sa-muted)]">Web Push · Android et navigateurs compatibles</p><p className="mt-1 text-sm font-bold">{pushChannels.webPush?"Service prêt":"Configuration incomplète"}</p><p className="mt-1 text-xs text-[var(--sa-muted)]">{pushChannels.webCount} navigateur(s) inscrit(s)</p></div><div className="sa-panel rounded-xl border p-4"><p className="text-xs font-semibold text-[var(--sa-muted)]">Application Android / Expo</p><p className="mt-1 text-sm font-bold">{pushChannels.expoCount} appareil(s) inscrit(s)</p><p className="mt-1 text-xs text-[var(--sa-muted)]">Jetons natifs actifs</p></div><div className="sa-panel rounded-xl border p-4"><p className="text-xs font-semibold text-[var(--sa-muted)]">Apple Push · application iOS</p><p className="mt-1 text-sm font-bold">{pushChannels.apns?"Clés APNs présentes":"Clés APNs à configurer"} · {pushChannels.apnsEnvironment}</p><p className="mt-1 text-xs text-[var(--sa-muted)]">{pushChannels.apnsCount} appareil(s) iOS inscrit(s)</p><p className="mt-1 text-[11px] text-[var(--sa-muted)]">Sans clés APNs, les alertes système iOS ne sont pas garanties.</p></div></section>
  <NotificationCampaignComposer/>
  <section className="sa-panel overflow-hidden rounded-2xl border"><div className="border-b border-[var(--sa-border)] p-5"><h2 className="text-base font-bold">Historique des diffusions</h2><p className="mt-1 text-xs text-[var(--sa-muted)]">40 campagnes les plus récentes · le nombre indique les notifications créées, pas le nombre de push confirmés par les appareils.</p></div>
   {error?<p className="p-5 text-sm text-red-700">Impossible de charger l’historique des campagnes.</p>:!campaigns?.length?<p className="p-5 text-sm text-[var(--sa-muted)]">Aucune campagne diffusée pour le moment.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[var(--sa-bg)] text-xs text-[var(--sa-muted)]"><tr><th className="px-4 py-3">Notification</th><th className="px-4 py-3">Audience</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Destinataires</th><th className="px-4 py-3">État</th><th className="px-4 py-3">Date</th></tr></thead><tbody>{campaigns.map(c=><tr key={c.id} className="border-t border-[var(--sa-border)]"><td className="px-4 py-3"><div className="flex items-center gap-3">{c.image_url?<Image src={c.image_url} alt="" width={80} height={80} unoptimized className="h-10 w-10 rounded-lg object-cover"/>:<span className="h-3 w-3 rounded-full" style={{backgroundColor:c.accent_color}}/>}<span className="font-semibold">{c.title}</span></div></td><td className="px-4 py-3">{audienceLabel[c.audience]??c.audience}</td><td className="px-4 py-3">{c.notification_type==="promotion"?"Promotion":"Information"}</td><td className="px-4 py-3 tabular-nums">{c.recipient_count}</td><td className="px-4 py-3">{c.status==="sent"?"Envoyée":c.status==="partial"?"Partielle":c.status==="failed"?"Échec":"En cours"}</td><td className="px-4 py-3 text-xs">{date(c.created_at)}</td></tr>)}</tbody></table></div>}
  </section>
 </section>;
}
