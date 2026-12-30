import "./emergency.css";
import Signals from "./Signals";
import Emergency from "./Emergency";
import { recentMfa } from "@/server/security/recent-mfa";
import SessionRegistry from "./SessionRegistry";
import Link from "next/link";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {getCurrentUserRole,requirePermission} from "@/server/auth/roles";
import AdminDataTable from "../_components/AdminDataTable";
import { ArrowUpRight, Clock3, History, Smartphone, ShieldCheck, ShieldX, UsersRound } from "lucide-react";
import "../_components/activity.css";
export const dynamic="force-dynamic";
export default async function AdminSecuritePage(){
 const user = await requirePermission("audit.view");
 const role = await getCurrentUserRole();
 if (role === "super_admin") {
   const { data, error } = await createSupabaseAdminClient()
     .from("super_admin_devices")
     .select("status")
     .eq("user_id", user.id);
   const recovery = await createSupabaseAdminClient(AbortSignal.timeout(3500)).rpc("revant_recovery_ready");
   const enrolled = user.factors?.some(f => f.status === "verified" && f.factor_type === "totp");
   const links = [
     { title: "Appareils enregistrés", href: "/admin/securite/appareils", icon: Smartphone,
       detail: "Consulter les appareils associés à ton compte et leur dernière activité." },
     { title: "Accès de l’équipe", href: "/admin/equipe?vue=equipe", icon: UsersRound,
       detail: "Vérifier les rôles, les comptes suspendus et les accès à révoquer." },
     { title: "Journal d’activité", href: "/admin/equipe?vue=activite", icon: History,
       detail: "Retrouver les dernières interventions de l’équipe et leur auteur." },
   ];
   return (
     <section className="activity-view">
       <header><div>
         <h1>Sécurité</h1>
         <p>Appareils du Super Admin et contrôle des accès de l’équipe.</p>
       </div></header>
       {error ? <p role="alert">Le registre des appareils est indisponible. Réessaie dans un instant.</p> : (
         <dl className="activity-stats">
           {[
             { state: "approved", label: "Autorisés", icon: ShieldCheck },
             { state: "pending", label: "En attente", icon: Clock3 },
             { state: "revoked", label: "Révoqués", icon: ShieldX },
           ].map(({ state, label, icon: Icon }) => (
             <div key={state}>
               <dt><Icon size={19} aria-hidden />{label}</dt>
               <dd>{data.filter(device => device.status === state).length}</dd>
             </div>
           ))}
         </dl>
       )}
       {!error && !data.length && (
         <p role="status">Aucun appareil enregistré pour ce compte. Le registre ne recense pas les sessions en cours.</p>
       )}
       {!recovery.error && recovery.data === true
         ? <Emergency ready={Boolean(await recentMfa(user.id))} />
         : <section className="emergency-panel" aria-label="Arrêt d’urgence">
             <div>
               <h2>Arrêt d’urgence indisponible</h2>
               <p role="status">{recovery.error
                 ? "Impossible de vérifier les accès de secours. Contacte le responsable du service."
                 : "Deux responsables doivent vérifier séparément leur accès de secours avant de pouvoir couper Revant."}</p>
             </div>
             <button type="button" disabled>Couper tous les accès</button>
           </section>}
       <section className="team-sessions">
         <h2><ShieldCheck size={21} aria-hidden /> Vérification en deux étapes</h2>
         {enrolled ? <p role="status">Ton application d’authentification est associée à ce compte.</p> : (
           <>
             <p>Ajoute un code à six chiffres à ta connexion Super Admin. Configure-le dans les dix minutes qui suivent ta connexion.</p>
             <Link className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold underline" href="/verification-admin" prefetch={false}>
               Configurer mon application <ArrowUpRight size={16} aria-hidden />
             </Link>
           </>
         )}
       </section>
       <Signals />
       <SessionRegistry ownerId={user.id} />
       <nav className="security-links" aria-label="Contrôles de sécurité">
         {links.map(({ title, href, icon: Icon, detail }) => (
           <Link href={href} prefetch={false} key={href}>
             <Icon size={22} aria-hidden />
             <span><strong>{title}</strong>{detail}</span>
             <ArrowUpRight size={18} aria-hidden />
           </Link>
         ))}
       </nav>
     </section>
   );
 }
 const db=createSupabaseAdminClient();const [{data:logs,error:le},{data:actions,error:ae}]=await Promise.all([db.from("audit_logs").select("id,actor_id,action,entity_type,entity_id,description,created_at").order("created_at",{ascending:false}).limit(100),db.from("admin_actions").select("id,admin_id,action,target_type,target_id,reason,created_at").order("created_at",{ascending:false}).limit(100)]);if(le||ae)throw new Error("Impossible de charger les journaux de sécurité.");
 const rows=[...(logs??[]).map(x=>({id:x.id,source:"Journal système",acteur:x.actor_id?.slice(0,8)??"Système",action:x.action,cible:x.entity_type,référence:x.entity_id?.slice(0,8)??null,détail:x.description,date:new Date(x.created_at).toLocaleString("fr-FR")})),...(actions??[]).map(x=>({id:x.id,source:"Action admin",acteur:x.admin_id.slice(0,8),action:x.action,cible:x.target_type,référence:x.target_id?.slice(0,8)??null,détail:x.reason,date:new Date(x.created_at).toLocaleString("fr-FR")}))].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,100);
 return <section className="space-y-4"><header><h1 className="text-xl font-bold">Sécurité et journaux d&apos;audit</h1><p className="mt-1 text-sm text-black/55">Journaux de sécurité en lecture seule.</p></header><AdminDataTable rows={rows} columns={[{key:"source",label:"Source"},{key:"acteur",label:"Acteur"},{key:"action",label:"Action"},{key:"cible",label:"Type"},{key:"référence",label:"Référence"},{key:"détail",label:"Détail"},{key:"date",label:"Date"}]}/></section>;
}
