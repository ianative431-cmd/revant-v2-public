"use client";
import { useActionState,useEffect,useState } from "react";
import { sendNotificationCampaignAction,type NotificationCampaignState } from "./actions";
const initial:NotificationCampaignState={error:null};
export default function NotificationCampaignComposer({requestId}:{requestId:string}){
 const [state,action,pending]=useActionState(sendNotificationCampaignAction,initial);
 const [title,setTitle]=useState("");const [body,setBody]=useState("");const [color,setColor]=useState("#F46A18");const [image,setImage]=useState<string|null>(null);const [actionLabel,setActionLabel]=useState("");
 useEffect(()=>()=>{if(image)URL.revokeObjectURL(image);},[image]);
 return <section className="sa-panel rounded-2xl border p-5">
  <div className="mb-5"><h2 className="text-base font-bold">Créer une notification</h2><p className="mt-1 text-xs text-[var(--sa-muted)]">Une diffusion crée une notification dans la boîte de réception de chaque compte ciblé. Les promotions ne sont diffusées qu’aux comptes ayant explicitement activé les offres commerciales. Le push dépend aussi des autorisations de l’appareil.</p></div>
  <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
   <form action={action} className="space-y-4">
    <input type="hidden" name="requestId" value={requestId}/>
    <label className="block"><span className="mb-1 block text-xs font-semibold">Destinataires</span><select name="audience" defaultValue="all" className="w-full rounded-xl border border-[var(--sa-border)] bg-white px-3 py-3 text-sm text-[#202939]"><option value="all">Tous les utilisateurs</option><option value="buyers">Acheteurs</option><option value="sellers">Vendeurs</option><option value="drivers">Livreurs actifs</option><option value="team">Équipe Revant</option></select></label>
    <label className="block"><span className="mb-1 block text-xs font-semibold">Nature de la notification</span><select name="notificationType" defaultValue="system" className="w-full rounded-xl border border-[var(--sa-border)] bg-white px-3 py-3 text-sm text-[#202939]"><option value="system">Information importante Revant</option><option value="promotion">Promotion / offre commerciale</option></select></label>
    <label className="block"><span className="mb-1 block text-xs font-semibold">Titre (3 à 90 caractères)</span><input name="title" required minLength={3} maxLength={90} value={title} onChange={e=>setTitle(e.target.value)} className="w-full rounded-xl border border-[var(--sa-border)] bg-white px-3 py-3 text-sm text-[#202939]" placeholder="Ex. Une nouveauté arrive sur Revant"/></label>
    <label className="block"><span className="mb-1 block text-xs font-semibold">Message (3 à 360 caractères)</span><textarea name="body" required minLength={3} maxLength={360} rows={4} value={body} onChange={e=>setBody(e.target.value)} className="w-full resize-y rounded-xl border border-[var(--sa-border)] bg-white px-3 py-3 text-sm text-[#202939]" placeholder="Rédige le message destiné aux utilisateurs."/></label>
    <div className="grid gap-4 sm:grid-cols-2">
     <label className="block"><span className="mb-1 block text-xs font-semibold">Couleur d’accent</span><div className="flex items-center gap-3 rounded-xl border border-[var(--sa-border)] bg-white p-2"><input type="color" name="accentColor" value={color} onChange={e=>setColor(e.target.value)} className="h-10 w-14 cursor-pointer border-0 bg-transparent"/><span className="font-mono text-xs text-[#202939]">{color.toUpperCase()}</span></div></label>
     <label className="block"><span className="mb-1 block text-xs font-semibold">Image (facultative, 5 Mo max.)</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e=>{const file=e.target.files?.[0];setImage(file?URL.createObjectURL(file):null);}} className="block w-full rounded-xl border border-[var(--sa-border)] bg-white p-2 text-xs text-[#202939]"/></label>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
     <label className="block"><span className="mb-1 block text-xs font-semibold">Texte du bouton (facultatif)</span><input name="actionLabel" maxLength={32} value={actionLabel} onChange={e=>setActionLabel(e.target.value)} className="w-full rounded-xl border border-[var(--sa-border)] bg-white px-3 py-3 text-sm text-[#202939]" placeholder="Découvrir"/></label>
     <label className="block"><span className="mb-1 block text-xs font-semibold">Lien interne du bouton</span><input name="actionUrl" className="w-full rounded-xl border border-[var(--sa-border)] bg-white px-3 py-3 text-sm text-[#202939]" placeholder="/compte/notifications"/></label>
    </div>
    {state.error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-800">{state.error}</p>}
    {state.message&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">{state.message}</p>}
    <label className="flex items-start gap-3 rounded-xl border border-[var(--sa-border)] p-3 text-xs leading-relaxed"><input type="checkbox" name="confirmDispatch" value="yes" required className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--sa-accent)]"/><span>Je confirme le contenu et l’audience de cette diffusion.</span></label>
    <button type="submit" disabled={pending} className="sa-primary-button w-full rounded-xl px-5 py-3 text-sm font-bold disabled:opacity-50">{pending?"Diffusion en cours…":"Créer et diffuser la notification"}</button>
   </form>
   <aside className="space-y-2"><p className="text-xs font-bold uppercase tracking-wider text-[var(--sa-muted)]">Aperçu en direct</p><article className="overflow-hidden rounded-2xl border bg-white shadow-sm" style={{borderColor:color+"66"}}><div className="h-2" style={{backgroundColor:color}}/>{image?<div className="h-36 bg-cover bg-center" style={{backgroundImage:"url("+image+")"}}/>:<div className="flex h-28 items-center justify-center bg-[#F7F4F0] text-xs text-[#777]">Aucune image</div>}<div className="p-4"><p className="text-[10px] font-bold uppercase tracking-wider" style={{color:"var(--tone)"}}>REVANT · NOTIFICATION</p><h3 className="mt-2 text-sm font-bold text-[#202939]">{title||"Titre de la notification"}</h3><p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-[#596273]">{body||"Le texte de ta notification apparaîtra ici."}</p>{actionLabel.trim()&&<span className="mt-4 inline-flex rounded-full px-4 py-2 text-xs font-bold text-white" style={{backgroundColor:color}}>{actionLabel.trim()}</span>}</div></article><p className="text-[11px] leading-relaxed text-[var(--sa-muted)]">La couleur et l’image sont visibles dans le centre de notifications. L’affichage des images dans les alertes système dépend aussi du navigateur et du téléphone.</p></aside>
  </div>
 </section>;
}
