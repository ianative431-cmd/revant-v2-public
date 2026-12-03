import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {getAdminUserDirectory} from "@/server/admin/user-directory";
import {requireSuperAdmin} from "@/server/auth/roles";
import {setAdminMemberRoleAction} from "@/server/admin/team-actions";
import {UsersRound,Zap,Clock3,ShieldCheck,Crown,Activity,UserPlus,KeyRound,Lock} from "lucide-react";

export const dynamic="force-dynamic";
const TEAM=["super_admin","admin","moderator","finance_admin","support_admin","kyc_admin","catalog_admin","associate"];
const ASSIGNABLE=["admin","moderator","finance_admin","support_admin","kyc_admin","catalog_admin","associate"];
const LABEL:Record<string,string>={super_admin:"Super Admin",admin:"Administrateur",moderator:"Modérateur",finance_admin:"Finance",support_admin:"Support",kyc_admin:"KYC",catalog_admin:"Catalogue",associate:"Associé"};
const DESCRIPTION:Record<string,string>={super_admin:"Contrôle intégral de la plateforme. Rôle protégé, non attribuable depuis cette page.",admin:"Gestion opérationnelle étendue de la marketplace et des comptes.",moderator:"Modération des contenus, boutiques et interactions.",finance_admin:"Consultation et gestion des opérations financières et retraits.",support_admin:"Traitement du support, commandes, litiges et signalements.",kyc_admin:"Vérification des dossiers KYC et suivi des comptes concernés.",catalog_admin:"Gestion du catalogue, des produits, catégories et boutiques.",associate:"Accès limité à la consultation des produits et boutiques."};
const initials=(s:string)=>s.split(/[ @._-]+/).filter(Boolean).slice(0,2).map(x=>x[0]?.toUpperCase()).join("")||"R";
const fmt=(s:string)=>new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(s));
export default async function AdminEquipePage(){
 await requireSuperAdmin();
 const db=createSupabaseAdminClient();
 const directory=await getAdminUserDirectory(500);
 const members=directory.filter(u=>u.roles.some(r=>TEAM.includes(r)));
 const candidates=directory.filter(u=>!u.roles.some(r=>TEAM.includes(r)));
 const ids=members.map(u=>u.id);
 const [{data:profiles,error:pe},{data:logs,error:le},{data:actions,error:ae},{count:logsToday,error:lte},{count:actionsToday,error:ate},{data:roleRows,error:re},{data:permissionRows,error:pr}]=await Promise.all([
  ids.length?db.from("profiles").select("id,display_name,first_name,last_name,is_suspended").in("id",ids):Promise.resolve({data:[],error:null}),
  db.from("audit_logs").select("id,actor_id,action,entity_type,created_at").order("created_at",{ascending:false}).limit(40),
  db.from("admin_actions").select("id,admin_id,action,target_type,created_at").order("created_at",{ascending:false}).limit(40),
  ids.length?db.from("audit_logs").select("id",{count:"exact",head:true}).gte("created_at",new Date(new Date().setHours(0,0,0,0)).toISOString()).in("actor_id",ids):Promise.resolve({count:0,error:null}),
  ids.length?db.from("admin_actions").select("id",{count:"exact",head:true}).gte("created_at",new Date(new Date().setHours(0,0,0,0)).toISOString()).in("admin_id",ids):Promise.resolve({count:0,error:null}),
  db.from("role_permissions").select("role,permission_id"),
  db.from("permissions").select("id,key,description").order("key")
 ]);
 if(pe||le||ae||lte||ate||re||pr)throw new Error("Impossible de charger les activités et permissions de l’équipe.");
 const pm=new Map((profiles??[]).map(p=>[p.id,p] as const));
 const memberIds=new Set(ids);
 const events=[...(logs??[]).filter(e=>e.actor_id&&memberIds.has(e.actor_id)).map(e=>({id:e.id,actor:e.actor_id!,action:e.action,target:e.entity_type??"Système",at:e.created_at})),...(actions??[]).filter(e=>memberIds.has(e.admin_id)).map(e=>({id:e.id,actor:e.admin_id,action:e.action,target:e.target_type,at:e.created_at}))].sort((a,b)=>new Date(b.at).getTime()-new Date(a.at).getTime()).slice(0,12);
 const permissionById=new Map((permissionRows??[]).map(p=>[p.id,p] as const));
 const rolePermissions=new Map<string,string[]>();
 for(const row of roleRows??[]){const p=permissionById.get(row.permission_id);if(p){const current=rolePermissions.get(row.role)??[];current.push(p.key);rolePermissions.set(row.role,current);}}
 const roleCount=members.reduce((n,u)=>n+u.roles.filter(r=>TEAM.includes(r)).length,0);
 const last=events[0]?.at;
 const candidateLabel=(u:typeof directory[number])=>u.email??u.phone??("Compte "+u.id.slice(0,8));
 return <div className="space-y-5">
  <header className="sa-page-heading"><div><h1>Équipe & permissions</h1><p>Attribue un rôle à chaque administrateur et contrôle ses accès aux espaces Revant.</p></div></header>
  <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
   <article className="sa-reference-kpi"><span className="sa-reference-kpi-icon blue"><UsersRound size={26}/></span><div><p className="sa-reference-kpi-label">Membres administratifs</p><p className="sa-reference-kpi-value">{members.length}</p><p className="sa-reference-kpi-note">Comptes avec accès admin</p></div></article>
   <article className="sa-reference-kpi"><span className="sa-reference-kpi-icon green"><Zap size={26}/></span><div><p className="sa-reference-kpi-label">Actions aujourd’hui</p><p className="sa-reference-kpi-value">{(logsToday??0)+(actionsToday??0)}</p><p className="sa-reference-kpi-note">D’après les journaux réels</p></div></article>
   <article className="sa-reference-kpi"><span className="sa-reference-kpi-icon amber"><ShieldCheck size={26}/></span><div><p className="sa-reference-kpi-label">Rôles attribués</p><p className="sa-reference-kpi-value">{roleCount}</p><p className="sa-reference-kpi-note">Un rôle administratif par membre</p></div></article>
   <article className="sa-reference-kpi"><span className="sa-reference-kpi-icon violet"><Clock3 size={26}/></span><div><p className="sa-reference-kpi-label">Dernière activité</p><p className="sa-reference-kpi-value text-[18px]">{last?fmt(last):"Aucune"}</p><p className="sa-reference-kpi-note">Activité administrative récente</p></div></article>
  </div>
  <section className="sa-reference-card space-y-4">
   <div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><UserPlus size={18}/>Ajouter un administrateur</h2><span className="text-[11px] text-[#667085]">{candidates.length} compte(s) disponibles</span></div>
   <p className="text-xs text-[#667085]">Sélectionne un compte Revant existant puis attribue-lui un rôle. Son rôle acheteur ou vendeur éventuel est conservé.</p>
   {candidates.length===0?<p className="rounded-xl bg-[#F4F5F7] p-4 text-xs text-[#667085]">Aucun autre compte disponible dans l’annuaire actuel.</p>:<form action={setAdminMemberRoleAction} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_240px_auto] md:items-end">
    <label className="grid gap-1.5 text-xs font-semibold text-[#344054]">Compte Revant<select name="userId" required className="sa-filter-input w-full">{candidates.map(u=><option key={u.id} value={u.id}>{candidateLabel(u)}</option>)}</select></label>
    <label className="grid gap-1.5 text-xs font-semibold text-[#344054]">Rôle à attribuer<select name="role" required defaultValue="support_admin" className="sa-filter-input w-full">{ASSIGNABLE.map(r=><option key={r} value={r}>{LABEL[r]}</option>)}</select></label>
    <button className="sa-primary-button inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold" type="submit"><UserPlus size={15}/>Ajouter à l’équipe</button>
   </form>}
  </section>
  <section className="sa-reference-card space-y-4">
   <div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><ShieldCheck size={18}/>Membres de l’équipe</h2><span className="text-[11px] text-[#667085]">{members.length} membre(s)</span></div>
   <div className="sa-reference-table-wrap"><table className="sa-reference-table min-w-[850px]"><thead><tr><th>Utilisateur</th><th>Rôle actuel</th><th>Statut</th><th>Dernière activité</th><th>Gestion des accès</th></tr></thead><tbody>
   {members.map(u=>{const p=pm.get(u.id);const name=p?.display_name||[p?.first_name,p?.last_name].filter(Boolean).join(" ")||u.email?.split("@")[0]||"Membre";const lastEvent=events.find(e=>e.actor===u.id);const r=u.roles.find(x=>TEAM.includes(x))??"admin";return <tr key={u.id}><td><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#E9E3F5] text-[11px] font-bold text-[#4D3479]">{initials(name)}</span><span><strong className="block text-[12px]">{name}</strong><small className="text-[10px] text-[#667085]">{u.email??u.phone??"Contact non renseigné"}</small></span></div></td><td><span className={"sa-role-pill "+(r==="super_admin"?"sa-role-super":r==="moderator"?"sa-role-moderator":r==="support_admin"?"sa-role-support":"sa-role-admin")}>{r==="super_admin"&&<Crown size={11} />}{LABEL[r]??r}</span></td><td><span className={"sa-status-dot "+(p?.is_suspended?"sa-status-pending":"")}/>{p?.is_suspended?"Suspendu":"Actif"}</td><td>{lastEvent?fmt(lastEvent.at):"Aucune activité"}</td><td>{r==="super_admin"?<span className="inline-flex items-center gap-1 text-[11px] text-[#667085]"><Lock size={13}/>Rôle protégé</span>:<form action={setAdminMemberRoleAction} className="flex items-center gap-2"><input type="hidden" name="userId" value={u.id}/><select name="role" defaultValue={r} aria-label={"Rôle de "+name} className="sa-filter-input min-w-[170px]">{ASSIGNABLE.map(x=><option key={x} value={x}>{LABEL[x]}</option>)}<option value="none">Retirer l’accès admin</option></select><button type="submit" className="sa-outline-button whitespace-nowrap">Enregistrer</button></form>}</td></tr>})}
   {members.length===0&&<tr><td colSpan={5} className="py-10 text-center text-[#667085]">Aucun membre administratif enregistré.</td></tr>}</tbody></table></div>
   <p className="text-[11px] text-[#667085]">Le rôle Super Admin est protégé. Un administrateur ne peut ni se promouvoir, ni modifier son propre rôle, ni attribuer un rôle Super Admin.</p>
  </section>
  <section className="sa-reference-card space-y-4">
   <div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><KeyRound size={18}/>Catalogue des rôles et de leurs permissions</h2><span className="text-[11px] text-[#667085]">Permissions réelles de Supabase</span></div>
   <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
    {TEAM.map(r=><article key={r} className="rounded-xl border border-[#E7E9EE] bg-white/70 p-4"><div className="mb-2 flex items-center justify-between gap-2"><strong className="text-[13px]">{LABEL[r]}</strong><span className="text-[10px] text-[#667085]">{(rolePermissions.get(r)??[]).length} permission(s)</span></div><p className="mb-3 text-[11px] leading-relaxed text-[#667085]">{DESCRIPTION[r]}</p><div className="flex flex-wrap gap-1.5">{(rolePermissions.get(r)??[]).map(p=><span key={p} className="rounded-full bg-[#F1F3F6] px-2 py-1 text-[9px] text-[#475467]">{p}</span>)}{!(rolePermissions.get(r)??[]).length&&<span className="text-[10px] text-[#98A2B3]">Aucune permission attribuée</span>}</div></article>)}
   </div>
  </section>
  <section className="sa-reference-card"><div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><Activity size={18}/>Journal d’activités</h2><span className="text-[11px] text-[#667085]">Historique réel · consultation seule</span></div>
   {events.length===0?<p className="p-6 text-center text-xs text-[#667085]">Aucune activité administrative enregistrée.</p>:events.map((e,i)=>{const p=pm.get(e.actor);const name=p?.display_name||[p?.first_name,p?.last_name].filter(Boolean).join(" ")||members.find(m=>m.id===e.actor)?.email?.split("@")[0]||"Membre";const tones=["","green","blue","violet","red"];return <div className="sa-activity-row" key={e.id}><span className={"sa-activity-dot "+tones[i%tones.length]}/><span className="w-[52px] shrink-0 text-[#667085]">{new Intl.DateTimeFormat("fr-FR",{hour:"2-digit",minute:"2-digit"}).format(new Date(e.at))}</span><span className="min-w-0 flex-1"><strong>{name}</strong> · {e.action.replaceAll("_"," ")} <span className="text-[#667085]">({e.target})</span></span><span className="hidden text-[10px] text-[#667085] sm:block">{fmt(e.at)}</span></div>})}
  </section>
 </div>;
}
