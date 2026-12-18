"use client";
import Link from "./CoreNavLink";
import {usePathname} from "next/navigation";
import {
  LayoutDashboard, ChartNoAxesCombined, Users, UsersRound, Store, Package,
  ShoppingCart, Wallet, ShieldCheck, Settings, LogOut, Truck, CreditCard,
  ReceiptText, Banknote, FolderTree, Scale, Headset, UserCheck, Megaphone,
  Gift, MessageCircle, BadgePercent, Bell, Home, Image, Smartphone, UserPlus, type LucideIcon
} from "lucide-react";
import {ADMIN_NAV_GROUPS} from "@/content/admin/nav";
import {signOutSuperAdminAction} from "@/app/admin-connexion/actions";
import SignOutForm from "@/components/native/SignOutForm";

type SuperAdminLink={label:string;href:string;icon:LucideIcon};
const SUPER_ADMIN_GROUPS:Array<{label:string;priority?:boolean;items:SuperAdminLink[]}>= [
 {label:"Pilotage",items:[
  {label:"Vue d'ensemble",href:"/admin",icon:LayoutDashboard},
  {label:"Analyses",href:"/admin/analytics",icon:ChartNoAxesCombined},
  {label:"Utilisateur vendeur",href:"/admin/utilisateur-vendeur",icon:Users},
  {label:"Équipe",href:"/admin/equipe",icon:UsersRound}
 ]},
 {label:"Priorité — opérations essentielles",priority:true,items:[
  {label:"Commandes",href:"/admin/commandes",icon:ShoppingCart},
  {label:"Finance",href:"/admin/finance",icon:Wallet},
  {label:"Paiements",href:"/admin/paiements",icon:CreditCard},
  {label:"Reçus & factures",href:"/admin/documents-financiers",icon:ReceiptText},
  {label:"Retraits",href:"/admin/retraits",icon:Banknote}
 ]},
 {label:"Marketplace & contrôle",items:[
  {label:"Boutiques",href:"/admin/boutiques",icon:Store},
  {label:"Produits",href:"/admin/produits",icon:Package},
  {label:"Catégories",href:"/admin/categories",icon:FolderTree},
  {label:"Livraisons",href:"/admin/livraisons",icon:Truck},
  {label:"Litiges",href:"/admin/litiges",icon:Scale},
  {label:"Vérification KYC",href:"/admin/kyc",icon:UserCheck},
  {label:"Support",href:"/admin/support",icon:Headset},
  {label:"Avis & signalements",href:"/admin/avis",icon:MessageCircle},
  {label:"Signalements",href:"/admin/signalements",icon:ShieldCheck},
  {label:"Utilisateurs",href:"/admin/utilisateurs",icon:Users},
  {label:"Vendeurs",href:"/admin/vendeurs",icon:Store}
 ]},
 {label:"Espaces spécialisés",items:[
  {label:"Maison Revant",href:"/admin/maison",icon:Home},
  {label:"Images des catégories",href:"/admin/categories/images",icon:Image},
  {label:"Appareils & sessions",href:"/admin/securite/appareils",icon:Smartphone}
 ]},
 {label:"Croissance & communication",items:[
  {label:"Notifications",href:"/admin/notifications",icon:Bell},
  {label:"Promotions",href:"/admin/promotions",icon:Megaphone},
  {label:"Parrainages",href:"/admin/parrainages",icon:Gift},
  {label:"Abonnements",href:"/admin/abonnements",icon:BadgePercent},
  {label:"WhatsApp Business",href:"/admin/whatsapp",icon:MessageCircle},
  {label:"Messages",href:"/admin/messages",icon:MessageCircle}
 ]},
 {label:"Administration",items:[
  {label:"Sécurité",href:"/admin/securite",icon:ShieldCheck},
  {label:"Demandes de suppression",href:"/admin/demandes-suppression",icon:UserCheck},
  {label:"Configuration",href:"/admin/parametres",icon:Settings}
 ]}
];
const LINKS=SUPER_ADMIN_GROUPS.flatMap(group=>group.items);
const ICONS:Record<string,LucideIcon>={
 "/admin":LayoutDashboard,"/admin/analytics":ChartNoAxesCombined,
 "/admin/utilisateurs":Users,"/admin/vendeurs":Store,"/admin/boutiques":Store,
 "/admin/produits":Package,"/admin/commandes":ShoppingCart,"/admin/finance":Wallet,
 "/admin/securite":ShieldCheck,"/admin/parametres":Settings,"/compte/notifications":Bell,
 "/admin/promotions":Megaphone,"/admin/notifications":Bell,"/admin/livraisons":Truck,
 "/admin/support":Headset,"/admin/litiges":Scale,"/admin/kyc":UserCheck,
 "/admin/avis":MessageCircle,"/admin/mon-equipe":UserPlus,"/admin/paiements":CreditCard,"/admin/documents-financiers":ReceiptText,
 "/admin/retraits":Banknote,"/admin/abonnements":BadgePercent,"/admin/messages":MessageCircle,
 "/admin/whatsapp":MessageCircle,"/admin/parrainages":Gift,"/admin/demandes-suppression":UserCheck
};
function canSee(item:(typeof ADMIN_NAV_GROUPS)[number]["items"][number],role:string,permissions:string[],adminAccessIdentity:boolean){
 if(item.superAdminOnly&&role!=="super_admin")return false;
 if(adminAccessIdentity&&item.href==="/admin/retraits")return false;
 return(item.requiredPermissions??[]).every(p=>permissions.includes(p));
}
export default function AdminSidebar({adminEmail,adminRole,adminPermissions,superAdminMode,adminAccessIdentity}:{adminEmail:string;adminRole:string;adminPermissions:string[];superAdminMode:"dark"|"light";adminAccessIdentity:boolean}){
 const pathname=usePathname();
 const active=(href:string)=>href==="/admin"?pathname==="/admin":pathname===href||pathname.startsWith(href+"/");
 if(adminRole==="super_admin")return <>
 <nav aria-label="Navigation Super Admin" className="revant-admin-mobile-nav sticky top-0 z-30 flex items-center gap-2 overflow-x-auto border-b px-3 py-2 md:hidden"><Link href="/admin" className="mr-1 shrink-0 px-2 text-sm font-extrabold text-white">Revant</Link>{LINKS.map(({label,href,icon:Icon})=><Link key={href} href={href} aria-current={active(href)?"page":undefined} className={"flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs "+(active(href)?"bg-[#F6D0A5] text-[#1D2430]":"bg-white/5 text-white/90")}><Icon size={14}/>{label}</Link>)}</nav>
 <aside data-appearance={superAdminMode} className="revant-admin-sidebar hidden min-h-screen flex-col md:flex"><Link href="/admin" className="sa-reference-brand"><strong>Revant</strong><span>Super Admin</span><i/></Link><nav className="sa-reference-nav flex-1">{SUPER_ADMIN_GROUPS.map(group=><section key={group.label} className="sa-reference-nav-group"><h2 className={group.priority?"sa-reference-nav-heading sa-reference-nav-heading-priority":"sa-reference-nav-heading"}>{group.label}</h2>{group.items.map(({label,href,icon:Icon})=><Link key={href} href={href} aria-current={active(href)?"page":undefined} className={group.priority?"sa-reference-nav-priority-link":undefined}><Icon size={18} strokeWidth={1.9}/><span>{label}</span></Link>)}</section>)}</nav><div className="sa-reference-sidebar-footer"><div className="sa-reference-premium"><span aria-hidden="true">♛</span><strong>Revant Premium</strong><span>Administration avancée</span></div><SignOutForm action={signOutSuperAdminAction} className="sa-reference-logout"><LogOut size={16}/>Se déconnecter</SignOutForm></div></aside></>;
 const groups=ADMIN_NAV_GROUPS.map(g=>({...g,items:g.items.filter(i=>canSee(i,adminRole,adminPermissions,adminAccessIdentity))})).filter(g=>g.items.length);
 const render=(item:(typeof ADMIN_NAV_GROUPS)[number]["items"][number])=>{const Icon=ICONS[item.href];if(!Icon)return null;return <Link key={item.href} href={item.href} aria-current={active(item.href)?"page":undefined} className={"flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] "+(active(item.href)?"bg-brand-accent text-white":"text-white/75 hover:bg-white/10")}><Icon size={16}/>{item.label}</Link>};
 return <><nav aria-label="Navigation administrateur" className="revant-admin-mobile-nav sticky top-0 z-30 flex items-center gap-2 overflow-x-auto border-b border-white/10 bg-brand-header px-3 py-2 md:hidden"><Link href="/admin" className="mr-1 shrink-0 text-xs font-semibold text-white">Revant Admin</Link>{groups.flatMap(g=>g.items).map(render)}</nav><aside className="revant-admin-sidebar hidden min-h-screen w-64 shrink-0 flex-col bg-brand-header px-3 py-5 text-white md:flex"><Link href="/admin" className="mb-7 px-3 text-base font-semibold">Revant <span className="block text-[10px] font-normal tracking-widest text-white/60">ADMIN</span></Link><div className="sa-reference-nav flex-1 space-y-5 overflow-y-auto">{groups.map(g=><section className="sa-reference-nav-group" key={g.label}><h2 className="sa-reference-nav-heading mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-white/50">{g.label}</h2><div className="space-y-1">{g.items.map(render)}</div></section>)}</div><div className="mt-5 border-t border-white/15 pt-4"><p className="px-3 text-xs">{adminEmail}</p><SignOutForm action={signOutSuperAdminAction} className="mt-3 flex items-center gap-2 px-3 text-xs text-white/75"><LogOut size={15}/>Se déconnecter</SignOutForm></div></aside></>;
}
