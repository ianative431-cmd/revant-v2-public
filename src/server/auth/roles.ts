import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { getCurrentUser } from "@/server/auth/session";
import { hasAdminAccessIdentity, hasValidAdminAccessSession } from "@/server/auth/admin-access";
import type { Enums } from "@/types/database";

export type AppRole = Enums<"user_role">;

const ADMIN_ROLES: AppRole[] = [
  "super_admin",
  "admin",
  "moderator",
  "finance_admin",
  "support_admin",
  "kyc_admin",
  "catalog_admin",
  "associate",
];

/**
 * Tous les rôles réels de l'utilisateur connecté (table user_roles —
 * un utilisateur peut cumuler plusieurs rôles). Jamais de donnée
 * simulée : interroge la vraie base à chaque appel.
 */
export async function getCurrentUserRoles(): Promise<AppRole[]> {
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  if (error) {
    throw new Error("Impossible de charger les rôles : " + error.message);
  }

  return (data ?? []).map((r) => r.role);
}

/**
 * Rôle principal pour les éléments d'interface qui affichent un seul rôle.
 * Les contrôles d'accès doivent utiliser les permissions cumulées, pas
 * uniquement ce rôle principal.
 */
export async function getCurrentUserRole(): Promise<AppRole> {
  const roles = await getCurrentUserRoles();
  for (const role of ADMIN_ROLES) {
    if (roles.includes(role)) return role;
  }
  if (roles.includes("seller")) return "seller";
  return "buyer";
}

/**
 * Retourne l'union des permissions attribuées à tous les rôles réels
 * de l'utilisateur. Les données viennent exclusivement de la matrice
 * role_permissions en base, jamais des métadonnées client.
 */
export async function getCurrentUserPermissions(): Promise<string[]> {
  const roles = await getCurrentUserRoles();
  if (roles.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const rpc = supabase.rpc.bind(supabase) as unknown as (name:string,args?:Record<string,never>)=>Promise<{data:unknown;error:{message:string}|null}>;
  const {data,error}=await rpc("current_user_permission_keys",{});
  if(error||!Array.isArray(data)||data.some(key=>typeof key!=="string")) throw new Error("Impossible de vérifier les permissions administrateur.");
  return [...new Set(data as string[])];
}

/**
 * Garde-fou serveur pour toute page ou Server Action réservée à
 * l'administration. Les rôles sont relus depuis la base à chaque requête.
 */
export async function requireAdmin() {
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect("/admin-connexion");

  const user = await requireUserWithLegalConsent();
  const roles = await getCurrentUserRoles();

  if (!roles.some((role) => ADMIN_ROLES.includes(role))) redirect("/admin-connexion?reason=not-admin");
  const keyBound = !roles.includes("super_admin") && (roles.includes("associate") || await hasAdminAccessIdentity(user.id));
  if (keyBound && !(await hasValidAdminAccessSession(user.id))) redirect("/admin-connexion?reason=key-required");
  return user;
}

/**
 * Vérifie une permission métier issue de role_permissions.
 */
export async function hasPermission(permissionKey: string): Promise<boolean> {
  const permissions = await getCurrentUserPermissions();
  return permissions.includes(permissionKey);
}

export async function requirePermission(permissionKey: string) {
  const user = await requireAdmin();
  if (!(await hasPermission(permissionKey))) redirect("/admin");
  return user;
}

/**
 * Garde-fou réservé au super administrateur.
 */
export async function requirePayoutReadPermission() {
  const user = await requirePermission("finance.view");
  const roles = await getCurrentUserRoles();
  if (!roles.includes("super_admin") && (roles.includes("associate") || await hasAdminAccessIdentity(user.id))) redirect("/admin");
  return user;
}

export async function requireSuperAdmin() {
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect("/admin-connexion");

  const user = await requireUserWithLegalConsent();
  const roles = await getCurrentUserRoles();

  if (!roles.includes("super_admin")) redirect("/admin");
  return user;
}
