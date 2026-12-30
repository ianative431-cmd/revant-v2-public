import "server-only";
import {verifiedOwnerSession} from "./owner-session";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { getCurrentUser } from "@/server/auth/session";
import { hasAdminAccessIdentity, hasValidAdminAccessSession } from "@/server/auth/admin-access";
import { resolveDeploymentMode } from "@/server/deployment-surface.mjs";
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
// React request-scoped cache: no persistent or cross-user authorization cache.
export const getCurrentUserRoles = cache(async (): Promise<AppRole[]> => {
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const [{ data, error }, teamMember] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", user.id),
    isCurrentAdminTeamMember(),
  ]);

  if (error) {
    throw new Error("Impossible de charger les rôles : " + error.message);
  }

  const roles = (data ?? []).map((r) => r.role);
  // Virtual app role only: team members are never inserted into public.user_roles.
  if (teamMember === true && !roles.includes("associate")) roles.push("associate");
  return roles;
});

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
export const getCurrentUserPermissions = cache(async (): Promise<string[]> => {
  const roles = await getCurrentUserRoles();
  if (roles.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const rpc = supabase.rpc.bind(supabase) as unknown as (name:string,args?:Record<string,never>)=>Promise<{data:unknown;error:{message:string}|null}>;
  const {data,error}=await rpc("current_user_permission_keys",{});
  if(error||!Array.isArray(data)||data.some(key=>typeof key!=="string")) throw new Error("Impossible de vérifier les permissions administrateur.");
  return [...new Set(data as string[])];
});

/**
 * Garde-fou serveur pour toute page ou Server Action réservée à
 * l'administration. Les rôles sont relus depuis la base à chaque requête.
 */
export const isCurrentAdminTeamMember = cache(async (): Promise<boolean> => {
  const supabase = await createSupabaseServerClient();
  const membershipRpc = supabase.rpc.bind(supabase) as unknown as (
    name: string, args?: Record<string, never>
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
  const { data, error } = await membershipRpc("current_user_is_admin_team_member", {});
  if (error) throw new Error("Impossible de vérifier l’appartenance à l’équipe Admin.");
  return data === true;
});

function adminDeploymentMode() {
  const mode = resolveDeploymentMode(process.env.REVANT_DEPLOYMENT_MODE, process.env.NODE_ENV);
  if (mode !== "combined" && mode !== "admin-private" && mode !== "super-admin-private") notFound();
  return mode;
}

export const requireAdmin = cache(async function requireAdmin() {
  const user = await requireAdminForMfa();
  // getCurrentUser() obtains this account from Supabase Auth, never from form data.
  // During enrollment rollout, accounts without a confirmed TOTP keep their existing login.
  if (!user.factors?.some(f => f.factor_type === "totp" && f.status === "verified")) return user;
  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.getClaims();
  if (error || data?.claims.sub !== user.id || data.claims.aal !== "aal2") {
    redirect("/verification-admin");
  }
  return user;
});

// Only the second-factor screen may use this first-stage guard.
export async function requireAdminForMfa() {
  const mode = adminDeploymentMode();
  const login = mode === "super-admin-private" ? "/super-admin-connexion" : "/admin-connexion";
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect(login);

  const user = await requireUserWithLegalConsent();
  const roles = await getCurrentUserRoles();
  if (mode === "super-admin-private" && !roles.includes("super_admin")) notFound();
  if (mode === "admin-private" && roles.includes("super_admin")) notFound();
  if (roles.includes("super_admin") && !await verifiedOwnerSession(user.id,user.app_metadata.revant_owner)) redirect("/revant-maitre");
  const teamMember = await isCurrentAdminTeamMember();

  if (!roles.some((role) => ADMIN_ROLES.includes(role)) && !teamMember) redirect("/admin-connexion?reason=not-admin");
  const keyBound = !roles.includes("super_admin") && (roles.includes("admin") || (!teamMember && roles.includes("associate")) || await hasAdminAccessIdentity(user.id));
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

export async function requireAdminTeamOwner() {
  const user = await requirePermission("team.manage");
  const roles = await getCurrentUserRoles();
  if (!roles.includes("admin") || roles.includes("super_admin")) redirect("/admin");
  return user;
}

export async function requireSuperAdmin() {
  const mode = adminDeploymentMode();
  if (mode === "admin-private") notFound();
  const user = await requireAdmin();
  const roles = await getCurrentUserRoles();
  if (!roles.includes("super_admin")) notFound();
  return user;
}
