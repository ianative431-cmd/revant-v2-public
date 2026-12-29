import Link from "next/link";
import ManualAdmin, { AdminLink } from "./ManualAdmin";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {getAdminUserDirectory} from "@/server/admin/user-directory";
import {requireSuperAdmin} from "@/server/auth/roles";
import {setAdminMemberRoleAction,setAdminMemberPermissionOverrideAction} from "@/server/admin/team-actions";
import AdminAccessKeyManager from "./AdminAccessKeyManager";
import {ChevronDown,UsersRound,Zap,Clock3,ShieldCheck,Crown,Activity,UserPlus,KeyRound,Lock} from "lucide-react";

export const dynamic="force-dynamic";
const TEAM=["super_admin","admin","moderator","finance_admin","support_admin","kyc_admin","catalog_admin","associate"];
const ASSIGNABLE=["moderator","finance_admin","support_admin","kyc_admin","catalog_admin"];
const LABEL:Record<string,string>={super_admin:"Super Admin",admin:"Administrateur",moderator:"Modérateur",finance_admin:"Finance",support_admin:"Support",kyc_admin:"KYC",catalog_admin:"Catalogue",associate:"Admin Marketing"};
const DESCRIPTION:Record<string,string>={super_admin:"Contrôle intégral de la plateforme. Rôle protégé, non attribuable depuis cette page.",admin:"Gestion opérationnelle étendue de la marketplace et des comptes.",moderator:"Modération des contenus, boutiques et interactions.",finance_admin:"Consultation et gestion des opérations financières et retraits.",support_admin:"Traitement du support, commandes, litiges et signalements.",kyc_admin:"Vérification des dossiers KYC et suivi des comptes concernés.",catalog_admin:"Gestion du catalogue, des produits, catégories et boutiques.",associate:"Accès opérationnel personnalisable par le Super Admin. Les retraits restent interdits."};
const initials=(s:string)=>s.split(/[ @._-]+/).filter(Boolean).slice(0,2).map(x=>x[0]?.toUpperCase()).join("")||"R";
const fmt=(s:string)=>new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(s));
const views = [
  { id: "administrateurs", label: "Administrateurs", icon: UserPlus },
  { id: "equipe", label: "Membres", icon: UsersRound },
  { id: "acces", label: "Accès spécialisés", icon: KeyRound },
  { id: "permissions", label: "Permissions", icon: ShieldCheck },
  { id: "activite", label: "Activité", icon: Activity },
];

export default async function AdminEquipePage({
  searchParams,
}: {
  searchParams: Promise<{ vue?: string; compte?: string }>;
}) {
  await requireSuperAdmin();
  const { vue, compte } = await searchParams;
  const view = views.find(({ id }) => id === vue) ?? views[0];
  const current = view.id;
  const showLogs = current === "activite" || current === "equipe";
 const db=createSupabaseAdminClient();
 const overrideDb=db as unknown as {from:(table:string)=>{select:(columns:string)=>{in:(column:string,values:string[])=>PromiseLike<{data:Array<{user_id:string;permission_id:number;granted:boolean;note:string|null;updated_at:string}>|null;error:unknown}>}}};
 const accessDb=db as unknown as {from:(table:string)=>{select:(columns:string)=>PromiseLike<{data:Array<{user_id:string;workspace_roles:string[]|null;username_normalized:string;username:string;active:boolean;created_at:string}>|null;error:unknown}>}};
 const directory=await getAdminUserDirectory(500);
 const members=directory.filter(u=>u.roles.some(r=>TEAM.includes(r)));
 const candidates=directory.filter(u=>!u.email?.endsWith("@admin.revant.invalid")&&!u.roles.some(r=>TEAM.includes(r)));
 const ids=members.map(u=>u.id);
 const [{data:profiles,error:pe},{data:logs,error:le},{data:actions,error:ae},{count:logsToday,error:lte},{count:actionsToday,error:ate},{data:roleRows,error:re},{data:permissionRows,error:pr},{data:overrideData,error:or},{data:accessData,error:accessError}]=await Promise.all([
  ids.length?db.from("profiles").select("id,display_name,first_name,last_name,is_suspended").in("id",ids):Promise.resolve({data:[],error:null}),
  showLogs ? db.from("audit_logs").select("id,actor_id,action,entity_type,created_at").order("created_at",{ascending:false}).limit(40) : Promise.resolve({ data: [], error: null }),
  showLogs ? db.from("admin_actions").select("id,admin_id,action,target_type,created_at").order("created_at",{ascending:false}).limit(40) : Promise.resolve({ data: [], error: null }),
  current === "activite" && ids.length?db.from("audit_logs").select("id",{count:"exact",head:true}).gte("created_at",new Date(new Date().setHours(0,0,0,0)).toISOString()).in("actor_id",ids):Promise.resolve({count:0,error:null}),
  current === "activite" && ids.length?db.from("admin_actions").select("id",{count:"exact",head:true}).gte("created_at",new Date(new Date().setHours(0,0,0,0)).toISOString()).in("admin_id",ids):Promise.resolve({count:0,error:null}),
  db.from("role_permissions").select("role,permission_id"),
  db.from("permissions").select("id,key,description").order("key"),
  ids.length?overrideDb.from("admin_user_permission_overrides").select("user_id,permission_id,granted,note,updated_at").in("user_id",ids):Promise.resolve({data:[],error:null}),
  accessDb.from("admin_access_identities").select("user_id,workspace_roles,username_normalized,username,active,created_at")
 ]);
 if(pe||le||ae||lte||ate||re||pr)throw new Error("Impossible de charger les activités et permissions de l’équipe.");
 const overrideSchemaReady=!or;
 const overrideRows=overrideSchemaReady?(overrideData??[]):[];
 const accessSchemaReady=!accessError;
 const accessRows=accessSchemaReady?(accessData?.filter(a=>!a.workspace_roles?.includes("member")&&!a.username_normalized.startsWith("removed:"))??[]):[];
 const accessByUser=new Map(accessRows.map(row=>[row.user_id,row] as const));
 const pm=new Map((profiles??[]).map(p=>[p.id,p] as const));
 const memberIds=new Set(ids);
 const events=[...(logs??[]).filter(e=>e.actor_id&&memberIds.has(e.actor_id)).map(e=>({id:e.id,actor:e.actor_id!,action:e.action,target:e.entity_type??"Système",at:e.created_at})),...(actions??[]).filter(e=>memberIds.has(e.admin_id)).map(e=>({id:e.id,actor:e.admin_id,action:e.action,target:e.target_type,at:e.created_at}))].sort((a,b)=>new Date(b.at).getTime()-new Date(a.at).getTime()).slice(0,12);
 const permissionById=new Map((permissionRows??[]).map(p=>[p.id,p] as const));
 const overrides=new Map(overrideRows.map(o=>[`${o.user_id}:${o.permission_id}`,o] as const));
 const rolePermissions=new Map<string,string[]>();
 for(const row of roleRows??[]){const p=permissionById.get(row.permission_id);if(p){const current=rolePermissions.get(row.role)??[];current.push(p.key);rolePermissions.set(row.role,current);}}
 const roleCount=members.reduce((n,u)=>n+u.roles.filter(r=>TEAM.includes(r)).length,0);
 const last=events[0]?.at;
 const candidateLabel=(u:typeof directory[number])=>u.email??u.phone??("Compte "+u.id.slice(0,8));
 const accessCandidates=directory.filter(u=>!u.email?.endsWith("@admin.revant.invalid")&&Boolean(u.email)&&!u.roles.includes("super_admin")&&!u.roles.some(r=>TEAM.includes(r)&&r!=="associate")).map(u=>({id:u.id,label:candidateLabel(u),username:accessByUser.get(u.id)?.username??null}));
 const accessIdentities=accessRows.filter(a=>!a.username_normalized.startsWith("adm:")).map(row=>({userId:row.user_id,username:row.username,active:row.active,createdAt:row.created_at,label:candidateLabel(directory.find(u=>u.id===row.user_id)??({id:row.user_id,email:null,phone:null} as typeof directory[number]))}));
 const accounts = accessRows
   .filter(a => a.username_normalized.startsWith("adm:"))
   .map(({ user_id, username, active, workspace_roles }) => ({
     user_id, username, active,
     roles: workspace_roles ?? ["operations"],
     exceptions: overrideRows
       .filter(o => o.user_id === user_id && !o.note?.startsWith("Profil · "))
       .map(o => ({ key: permissionById.get(o.permission_id)?.key ?? "", granted: o.granted })),
   }));

 const navigation = (
  <nav className="access-nav" aria-label="Gestion de l’équipe">
    {views.map(({ id, label, icon: Icon }) => (
      <Link key={id} prefetch={false} aria-current={current === id ? "page" : undefined}
        href={id === "administrateurs" ? "/admin/equipe" : "/admin/equipe?vue=" + id}>
        <Icon size={17} aria-hidden />{label}
        {id === "equipe" && <span>{members.length}</span>}
      </Link>
    ))}
  </nav>
 );

 return <div className="access-hub space-y-5">
  <div className="access-top">
    <h1>Équipe et accès</h1>
    <AdminLink />
  </div>
  {navigation}
  <details className="access-menu" key={current}>
    <summary><view.icon size={18} aria-hidden />{view.label}<ChevronDown size={17} aria-hidden /></summary>
    {navigation}
  </details>
  {current === "administrateurs" && (accessSchemaReady
    ? <ManualAdmin key={compte} accounts={accounts} initialTarget={compte} />
    : <p role="alert">Registre des accès indisponible.</p>)}
  {current === "activite" && <>
  <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
   <article className="sa-reference-kpi"><span className="sa-reference-kpi-icon blue"><UsersRound size={26}/></span><div><p className="sa-reference-kpi-label">Membres administratifs</p><p className="sa-reference-kpi-value">{members.length}</p><p className="sa-reference-kpi-note">Comptes avec accès admin</p></div></article>
   <article className="sa-reference-kpi"><span className="sa-reference-kpi-icon green"><Zap size={26}/></span><div><p className="sa-reference-kpi-label">Actions aujourd’hui</p><p className="sa-reference-kpi-value">{(logsToday??0)+(actionsToday??0)}</p><p className="sa-reference-kpi-note">D’après les journaux réels</p></div></article>
   <article className="sa-reference-kpi"><span className="sa-reference-kpi-icon amber"><ShieldCheck size={26}/></span><div><p className="sa-reference-kpi-label">Rôles attribués</p><p className="sa-reference-kpi-value">{roleCount}</p><p className="sa-reference-kpi-note">Un rôle administratif par membre</p></div></article>
   <article className="sa-reference-kpi"><span className="sa-reference-kpi-icon violet"><Clock3 size={26}/></span><div><p className="sa-reference-kpi-label">Dernière activité</p><p className="sa-reference-kpi-value text-[18px]">{last?fmt(last):"Aucune"}</p><p className="sa-reference-kpi-note">Activité administrative récente</p></div></article>
  </div>
  <section className="sa-reference-card"><div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><Activity size={18}/>Journal d’activités</h2><span className="text-[11px] text-[#667085]">Historique réel · consultation seule</span></div>
   {events.length===0?<p className="p-6 text-center text-xs text-[#667085]">Aucune activité administrative enregistrée.</p>:events.map((e,i)=>{const p=pm.get(e.actor);const name=p?.display_name||[p?.first_name,p?.last_name].filter(Boolean).join(" ")||members.find(m=>m.id===e.actor)?.email?.split("@")[0]||"Membre";const tones=["","green","blue","violet","red"];return <div className="sa-activity-row" key={e.id}><span className={"sa-activity-dot "+tones[i%tones.length]}/><span className="w-[52px] shrink-0 text-[#667085]">{new Intl.DateTimeFormat("fr-FR",{hour:"2-digit",minute:"2-digit"}).format(new Date(e.at))}</span><span className="min-w-0 flex-1"><strong>{name}</strong> · {e.action.replaceAll("_"," ")} <span className="text-[#667085]">({e.target})</span></span><span className="hidden text-[10px] text-[#667085] sm:block">{fmt(e.at)}</span></div>})}
  </section>
  </>}
  {current === "acces" && <>
  <section className="sa-reference-card space-y-4">
   <div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><UserPlus size={18}/>Attribuer un rôle spécialisé</h2><span className="text-[11px] text-[#667085]">{candidates.length} compte(s) disponibles</span></div>
   <p className="text-xs text-[#667085]">Sélectionne un compte Revant existant puis attribue-lui un rôle. Son rôle acheteur ou vendeur éventuel est conservé.</p>
   {candidates.length===0?<p className="rounded-xl bg-[#F4F5F7] p-4 text-xs text-[#667085]">Aucun autre compte disponible dans l’annuaire actuel.</p>:<form action={setAdminMemberRoleAction} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_240px_auto] md:items-end">
    <label className="grid gap-1.5 text-xs font-semibold text-[#344054]">Compte Revant<select name="userId" required className="sa-filter-input w-full">{candidates.map(u=><option key={u.id} value={u.id}>{candidateLabel(u)}</option>)}</select></label>
    <label className="grid gap-1.5 text-xs font-semibold text-[#344054]">Rôle à attribuer<select name="role" required defaultValue="support_admin" className="sa-filter-input w-full">{ASSIGNABLE.map(r=><option key={r} value={r}>{LABEL[r]}</option>)}</select></label>
    <button className="sa-primary-button inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold" type="submit"><UserPlus size={15}/>Ajouter à l’équipe</button>
   </form>}
  </section>
  <section className="sa-reference-card space-y-4">
   <div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><KeyRound size={18}/>Accès Admin par clé</h2><span className="text-[11px] text-[#667085]">Contrôle Super Admin</span></div>
   <p className="text-xs text-[#667085]">Accès Admin Marketing pour un compte Revant existant. Utiliser le bouton « Accès Admin Marketing » sur la page Administrateur.</p>
   <AdminAccessKeyManager candidates={accessCandidates} identities={accessIdentities} schemaReady={accessSchemaReady}/>
  </section>
  </>}
  {current === "equipe" &&
  <section className="sa-reference-card space-y-4">
   <div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><ShieldCheck size={18}/>Membres de l’équipe</h2><span className="text-[11px] text-[#667085]">{members.length} membre(s)</span></div>
   <div className="sa-reference-table-wrap"><table className="sa-reference-table min-w-[850px]"><thead><tr><th>Utilisateur</th><th>Rôle actuel</th><th>Statut</th><th>Dernière activité</th><th>Gestion des accès</th></tr></thead><tbody>
   {members.map(u=>{const p=pm.get(u.id);const name=p?.display_name||[p?.first_name,p?.last_name].filter(Boolean).join(" ")||u.email?.split("@")[0]||"Membre";const lastEvent=events.find(e=>e.actor===u.id);const r=u.roles.find(x=>TEAM.includes(x))??"admin";return <tr key={u.id}><td><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#E9E3F5] text-[11px] font-bold text-[#4D3479]">{initials(name)}</span><span><strong className="block text-[12px]">{name}</strong><small className="text-[10px] text-[#667085]">{u.email?.endsWith("@admin.revant.invalid")?"Accès manuel":u.email??u.phone??"Contact non renseigné"}</small></span></div></td><td><span className={"sa-role-pill "+(r==="super_admin"?"sa-role-super":r==="moderator"?"sa-role-moderator":r==="support_admin"?"sa-role-support":"sa-role-admin")}>{r==="super_admin"&&<Crown size={11} />}{LABEL[r]??r}</span></td><td><span className={"sa-status-dot "+(p?.is_suspended?"sa-status-pending":"")}/>{p?.is_suspended?"Suspendu":"Actif"}</td><td>{lastEvent?fmt(lastEvent.at):"Aucune activité"}</td><td>{r==="super_admin"?<span className="inline-flex items-center gap-1 text-[11px] text-[#667085]"><Lock size={13}/>Rôle protégé</span>:r==="admin"?accounts.some(a=>a.user_id===u.id)?<Link prefetch={false} href={"/admin/equipe?compte="+u.id} className="underline">Gérer l’accès</Link>:<Link prefetch={false} href="/admin/equipe?vue=permissions" className="underline">Permissions</Link>:r==="associate"?<span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6941C6]"><KeyRound size={13}/>Admin Marketing · accès géré par clé</span>:<form action={setAdminMemberRoleAction} className="flex items-center gap-2"><input type="hidden" name="userId" value={u.id}/><select name="role" defaultValue={r} aria-label={"Rôle de "+name} className="sa-filter-input min-w-[170px]">{ASSIGNABLE.map(x=><option key={x} value={x}>{LABEL[x]}</option>)}<option value="none">Retirer l’accès admin</option></select><button type="submit" className="sa-outline-button whitespace-nowrap">Enregistrer</button></form>}</td></tr>})}
   {members.length===0&&<tr><td colSpan={5} className="py-10 text-center text-[#667085]">Aucun membre administratif enregistré.</td></tr>}</tbody></table></div>
   <p className="text-[11px] text-[#667085]">Le rôle Super Admin est protégé. Un administrateur ne peut ni se promouvoir, ni modifier son propre rôle, ni attribuer un rôle Super Admin.</p>
  </section>
  }
  {current === "permissions" && <>
  <section className="sa-reference-card space-y-4">
   <div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><KeyRound size={18}/>Permissions individuelles</h2><span className="text-[11px] text-[#667085]">Exceptions par administrateur</span></div>
   <p className="text-xs text-[#667085]">Les permissions individuelles remplacent le droit hérité du rôle uniquement pour la permission choisie. « Hériter » rétablit automatiquement le droit du rôle.</p>
   {!overrideSchemaReady&&<div role="status" className="rounded-xl border border-[#F2D49B] bg-[#FFF8E8] p-3 text-xs leading-relaxed text-[#805B16]">La migration des permissions individuelles n’est pas encore disponible dans la base connectée. Les commandes sont temporairement désactivées. Après application de la migration, recharge cette page pour les activer.</div>}
   <div className="space-y-3">
    {members.filter(u=>!u.roles.includes("super_admin")).map(u=>{const p=pm.get(u.id);const name=p?.display_name||[p?.first_name,p?.last_name].filter(Boolean).join(" ")||u.email?.split("@")[0]||"Membre";const role=u.roles.find(x=>TEAM.includes(x))??"admin";return <details key={u.id} className="group rounded-xl border border-[#E7E9EE] bg-white/70">
     <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3"><span><strong className="block text-xs text-[#344054]">{name}</strong><small className="text-[10px] text-[#667085]">{LABEL[role]??role} · {u.email??u.phone??u.id.slice(0,8)}</small></span><span className="text-[11px] font-semibold text-[#667085]">Gérer les permissions　⌄</span></summary>
     <div className="grid gap-2 border-t border-[#E7E9EE] p-3 md:grid-cols-2 xl:grid-cols-3">
      {(permissionRows??[]).map(permission=>{const current=overrides.get(`${u.id}:${permission.id}`);const inherited=(rolePermissions.get(role)??[]).includes(permission.key);const withdrawalLocked=permission.key==="payouts.manage"&&(accessByUser.has(u.id)||u.roles.includes("associate"));const mode=current?(current.granted?"grant":"revoke"):"inherit";if(withdrawalLocked)return <div key={permission.id} className="space-y-2 rounded-lg border border-[#F2D49B] bg-[#FFF8E8] p-3"><div className="flex items-start justify-between gap-2"><span className="min-w-0"><strong className="block break-all text-[11px] text-[#805B16]">{permission.key}</strong><small className="text-[10px] text-[#805B16]">{permission.description??"Permission de la plateforme"}</small></span><span className="shrink-0 rounded-full bg-[#FCE8C5] px-2 py-1 text-[9px] font-semibold text-[#805B16]">Verrouillée</span></div><p className="text-[10px] leading-relaxed text-[#805B16]">Ce compte ne peut pas recevoir le droit de retrait. Le blocage est imposé côté serveur et base de données.</p></div>;return <form key={permission.id} action={setAdminMemberPermissionOverrideAction} className="space-y-2 rounded-lg border border-[#EAECF0] bg-[#FAFAFB] p-3">
       <input type="hidden" name="userId" value={u.id}/><input type="hidden" name="permissionKey" value={permission.key}/>
       <div className="flex items-start justify-between gap-2"><span className="min-w-0"><strong className="block break-all text-[11px] text-[#344054]">{permission.key}</strong><small className="text-[10px] text-[#667085]">{permission.description??"Permission de la plateforme"}</small></span><span className={"shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold "+(current?(current.granted?"bg-[#E8F7EF] text-[#167447]":"bg-[#FDECEC] text-[#B42318]"):"bg-[#EEF2F6] text-[#475467]")}>{current?(current.granted?"Accordée":"Retirée"):(inherited?"Héritée · active":"Héritée · inactive")}</span></div>
       <label className="grid gap-1 text-[10px] font-semibold text-[#475467]">Règle individuelle<select name="mode" defaultValue={mode} disabled={!overrideSchemaReady} className="sa-filter-input w-full"><option value="inherit">Hériter du rôle</option><option value="grant">Accorder</option><option value="revoke">Retirer</option></select></label>
       <input name="note" maxLength={500} placeholder="Note d’audit (facultative)" defaultValue={current?.note??""} disabled={!overrideSchemaReady} className="sa-filter-input w-full text-[10px]"/>
       <button type="submit" disabled={!overrideSchemaReady} className="sa-outline-button w-full disabled:cursor-not-allowed disabled:opacity-50">Enregistrer cette permission</button>
      </form>})}
     </div>
    </details>})}
    {members.filter(u=>!u.roles.includes("super_admin")).length===0&&<p className="py-5 text-center text-xs text-[#667085]">Aucun administrateur éligible aux permissions individuelles.</p>}
   </div>
  </section>
  <section className="sa-reference-card space-y-4">
   <div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><KeyRound size={18}/>Catalogue des rôles et de leurs permissions</h2><span className="text-[11px] text-[#667085]">Permissions réelles de Supabase</span></div>
   <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
    {TEAM.map(r=><article key={r} className="rounded-xl border border-[#E7E9EE] bg-white/70 p-4"><div className="mb-2 flex items-center justify-between gap-2"><strong className="text-[13px]">{LABEL[r]}</strong><span className="text-[10px] text-[#667085]">{(rolePermissions.get(r)??[]).length} permission(s)</span></div><p className="mb-3 text-[11px] leading-relaxed text-[#667085]">{DESCRIPTION[r]}</p><div className="flex flex-wrap gap-1.5">{(rolePermissions.get(r)??[]).map(p=><span key={p} className="rounded-full bg-[#F1F3F6] px-2 py-1 text-[9px] text-[#475467]">{p}</span>)}{!(rolePermissions.get(r)??[]).length&&<span className="text-[10px] text-[#98A2B3]">Aucune permission attribuée</span>}</div></article>)}
   </div>
  </section>
  </>}
 </div>;
}
