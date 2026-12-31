import { workspaceRoles } from "@/server/admin/workspace-roles";
import { paletteIndex, palettes } from "./palettes";
import { Settings2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { requireAdmin, getCurrentUserRole, getCurrentUserPermissions } from "@/server/auth/roles";
import { hasAdminAccessIdentity } from "@/server/auth/admin-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import NotificationRealtimeSync from "@/components/notifications/NotificationRealtimeSync";
import AdminPwaRegister from "@/components/pwa/AdminPwaRegister";
import AdminSidebar, { OwnerTrail } from "./AdminSidebar";
import SuperAdminThemeToggle from "./SuperAdminThemeToggle";
import AdminOfflineStatus from "./AdminOfflineStatus";
import { Search, Bell } from "lucide-react";
import "../super-admin-reference.css";
import "../super-admin-contrast-overrides.css";
import "../super-admin-design-system.css";
import "../super-admin-minimal.css";
import "../super-admin-pay-reference.css";
import "../revant-violet-wallet.css";
import "./core-motion.css";
import "./studio.css";
import "./workspace.css";
import "./desk.css";
import "./director.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Revant — Super Admin",
  applicationName: "Revant Super Admin",
  manifest: "/admin/manifest.webmanifest",
  icons: { apple: "/images/revant-box-mark-192.png" },
  appleWebApp: { capable: true, title: "Super Admin", statusBarStyle: "black-translucent" },
};
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const role = await getCurrentUserRole();
  const isSuperAdmin = role === "super_admin";
  const [permissions, adminAccessIdentity, notificationResult, cookieStore, profiles] = await Promise.all([
    getCurrentUserPermissions(),
    isSuperAdmin ? false : hasAdminAccessIdentity(user.id),
    isSuperAdmin || role === "admin"
      ? createSupabaseServerClient().then((db) =>
          db
            .from("notifications")
            .select("id", { count: "exact", head: true })
            .eq("user_id", user.id)
            .is("read_at", null),
        )
      : Promise.resolve({ count: 0 }),
    cookies(),
    role === "admin" ? workspaceRoles(user.id) : [],
  ]);
  const unreadCount = notificationResult.count;
  const saved = cookieStore.get("revant-super-admin-appearance")?.value;
  const mode = saved === "dark" ? "dark" : "light";
  const palette = paletteIndex(cookieStore.get("revant-studio-palette")?.value);
  const flat = cookieStore.get("revant-studio-flat")?.value === "1";
  const compact = cookieStore.get("revant-studio-compact")?.value === "1";
  const display =
    user.app_metadata.revant_manual_admin || user.app_metadata.revant_manual_member
      ? String(user.user_metadata.display_name ?? "Administrateur")
      : (user.email?.split("@")[0]?.replace(/[._-]+/g, " ") ?? "Administrateur");
  const initials =
    display
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((x) => x[0]?.toUpperCase())
      .join("") || "RA";
  return (
    <div
      className="revant-admin-shell min-h-screen md:flex revant-super-admin-theme"
      data-owner={isSuperAdmin ? "true" : undefined}
      data-team-admin={!isSuperAdmin ? "true" : undefined}
      style={palettes[palette].vars as React.CSSProperties}
      data-palette={palette}
      data-flat={Number(flat)}
      data-compact={Number(compact)}
      data-super-admin-mode={mode}
    >
      <NotificationRealtimeSync userId={user.id} />
      <AdminPwaRegister />
      <a className="rv-skip" href="#contenu">
        Aller au contenu
      </a>
      <AdminSidebar
        profiles={profiles}
        adminRole={role}
        adminPermissions={permissions}
        adminAccessIdentity={adminAccessIdentity}
      />
      <div className="rv-frame">
        <header className="rv-bar">
          {isSuperAdmin ? (
            <form action="/admin/utilisateur-vendeur" method="get" className="sa-global-search">
              <Search size={17} />
              <input
                name="q"
                placeholder="Rechercher dans l’annuaire…"
                aria-label="Rechercher un utilisateur ou une boutique"
              />
            </form>
          ) : (
            <Link href="/admin" className="rv-name">
              Revant<span> / Administration</span>
            </Link>
          )}
          <div className="rv-tools">
            <AdminOfflineStatus />
            <Link
              href={isSuperAdmin ? "/admin/parametres" : "/admin/apparence"}
              aria-label="Personnalisation"
              className="studio-gear"
            >
              <Settings2 size={20} />
            </Link>
            <SuperAdminThemeToggle compact initialAppearance={mode} />
            <Link
              href="/compte/notifications"
              aria-label="Notifications"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#202939] hover:bg-[#F3EEE8]"
            >
              <Bell size={20} />
              {(unreadCount ?? 0) > 0 && (
                <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E96B22] px-1 text-[9px] font-bold text-white">
                  {(unreadCount ?? 0) > 99 ? "99+" : unreadCount}
                </span>
              )}
            </Link>
            <Link
              href={isSuperAdmin ? "/admin/parametres" : "/admin/apparence"}
              className="rv-account"
              aria-label={"Réglages de " + display}
            >
              <span className="sa-avatar">{initials}</span>
              <span className="hidden sm:block">
                <strong className="block capitalize">{display}</strong>
                <small className="text-[10px] text-[#667085]">
                  {isSuperAdmin ? "Super Admin" : "Administration"}
                </small>
              </span>
            </Link>
          </div>
        </header>
        <main className="sa-page" id="contenu" tabIndex={-1}>
          {isSuperAdmin && <OwnerTrail />}
          {children}
        </main>
      </div>
    </div>
  );
}
