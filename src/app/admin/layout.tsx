import type { Metadata } from "next";
import { cookies } from "next/headers";
import { requireAdmin, getCurrentUserRole, getCurrentUserPermissions } from "@/server/auth/roles";
import AdminPwaRegister from "@/components/pwa/AdminPwaRegister";
import AdminSidebar from "./AdminSidebar";
import SuperAdminThemeToggle from "./SuperAdminThemeToggle";
import { Search, Bell, ChevronDown } from "lucide-react";
import "../super-admin-reference.css";
import "../super-admin-contrast-overrides.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title:"Revant — Super Admin", applicationName:"Revant Super Admin", manifest:"/admin/manifest.webmanifest", appleWebApp:{capable:true,title:"Revant Admin",statusBarStyle:"black-translucent"}, icons:{icon:"/images/logo-super-admin-512.png",apple:"/images/logo-super-admin-512.png"} };
export default async function AdminLayout({children}:{children:React.ReactNode}){
 const user=await requireAdmin();const [role,permissions]=await Promise.all([getCurrentUserRole(),getCurrentUserPermissions()]);const isSuperAdmin=role==="super_admin";const cookieStore=await cookies();const saved=cookieStore.get("revant-super-admin-appearance")?.value;const mode=saved==="dark"?"dark":"light";const display=user.email?.split("@")[0]?.replace(/[._-]+/g," ")??"Administrateur";const initials=display.split(" ").filter(Boolean).slice(0,2).map(x=>x[0]?.toUpperCase()).join("")||"RA";
 return <div className={`revant-admin-shell min-h-screen md:flex ${isSuperAdmin?"revant-super-admin-theme":"bg-brand-bg"}`} data-super-admin-mode={isSuperAdmin?mode:undefined}><AdminPwaRegister/><AdminSidebar adminEmail={user.email??"—"} adminRole={role} adminPermissions={permissions} superAdminMode={mode}/><div className={isSuperAdmin?"sa-main-column":"flex-1 min-w-0"}>{isSuperAdmin&&<header className="sa-topbar"><form action="/admin/utilisateur-vendeur" method="get" className="sa-global-search"><Search size={17}/><input name="q" placeholder="Rechercher un utilisateur, une boutique…" aria-label="Rechercher un utilisateur ou une boutique"/></form><div className="flex items-center gap-4"><SuperAdminThemeToggle compact initialAppearance={mode}/><span className="text-[#202939]" aria-label="Notifications"><Bell size={20}/></span><div className="sa-topbar-profile"><span className="sa-avatar">{initials}</span><span className="hidden sm:block"><strong className="block capitalize">{display}</strong><small className="text-[10px] text-[#667085]">Super Admin</small></span><ChevronDown size={14}/></div></div></header>}<main className={isSuperAdmin?"sa-page":"flex-1 px-4 py-6 md:px-8"}>{children}</main></div></div>;
}
