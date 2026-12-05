import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAdminUserDirectory } from "@/server/admin/user-directory";
import { requireAdminTeamOwner } from "@/server/auth/roles";
import {
  addAdminTeamMemberAction,
  updateAdminTeamMemberPermissionsAction,
  setAdminTeamMemberStatusAction,
  removeAdminTeamMemberAction,
} from "./actions";
import { UsersRound, UserPlus, ShieldCheck, Lock, UserX } from "lucide-react";

export const dynamic = "force-dynamic";

const PERMISSIONS = [
  { key: "users.view", label: "Consulter les utilisateurs" },
  { key: "users.manage", label: "Gérer les utilisateurs" },
  { key: "products.view", label: "Consulter les produits" },
  { key: "products.manage", label: "Gérer les produits" },
  { key: "shops.view", label: "Consulter les boutiques" },
  { key: "shops.manage", label: "Gérer les boutiques" },
  { key: "catalog.manage", label: "Gérer le catalogue" },
  { key: "support.manage", label: "Gérer le support et les commandes" },
  { key: "whatsapp.manage", label: "Gérer WhatsApp Business" },
  { key: "marketing.manage", label: "Gérer le marketing" },
] as const;

const ADMIN_ROLES = new Set(["super_admin", "admin", "moderator", "finance_admin", "support_admin", "kyc_admin", "catalog_admin", "associate"]);
const labelFor = (user: { email: string | null; phone: string | null; id: string }) => user.email ?? user.phone ?? `Compte ${user.id.slice(0, 8)}`;

type Query = PromiseLike<{ data: unknown; error: { message: string } | null }> & {
  eq: (column: string, value: unknown) => Query;
  in: (column: string, values: unknown[]) => Query;
  order: (column: string, options?: { ascending?: boolean }) => Query;
  maybeSingle: () => Query;
};

export default async function AdminMyTeamPage() {
  const owner = await requireAdminTeamOwner();
  const directory = await getAdminUserDirectory(500);
  const db = createSupabaseAdminClient() as unknown as { from: (table: string) => { select: (columns: string) => Query } };
  const { data: teamData, error: teamError } = await db.from("admin_teams").select("id").eq("owner_user_id", owner.id).maybeSingle();
  if (teamError) throw new Error("Impossible de charger ton équipe Admin.");
  const team = teamData as { id: string } | null;

  let members: Array<{ id: string; user_id: string; status: "active" | "suspended"; created_at: string }> = [];
  let teamPermissions: Array<{ member_id: string; permission_id: number }> = [];
  if (team) {
    const { data, error } = await db.from("admin_team_members").select("id,user_id,status,created_at").eq("team_id", team.id).order("created_at", { ascending: false });
    if (error) throw new Error("Impossible de charger les membres de ton équipe.");
    members = (data ?? []) as typeof members;
    if (members.length) {
      const { data: permissionData, error: permissionError } = await db.from("admin_team_permissions").select("member_id,permission_id").in("member_id", members.map((member) => member.id));
      if (permissionError) throw new Error("Impossible de charger les permissions de l’équipe.");
      teamPermissions = (permissionData ?? []) as typeof teamPermissions;
    }
  }

  const memberIds = new Set(members.map((member) => member.user_id));
  const eligibleUsers = directory.filter((user) => !memberIds.has(user.id) && !user.roles.some((role) => ADMIN_ROLES.has(role)));
  const userIds = members.map((member) => member.user_id);
  let profiles: Array<{ id: string; display_name: string | null; first_name: string | null; last_name: string | null }> = [];
  if (userIds.length) {
    const { data, error } = await db.from("profiles").select("id,display_name,first_name,last_name").in("id", userIds);
    if (error) throw new Error("Impossible de charger les profils des collaborateurs.");
    profiles = (data ?? []) as typeof profiles;
  }
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const permissionIdsByMember = new Map<string, Set<number>>();
  for (const permission of teamPermissions) {
    const current = permissionIdsByMember.get(permission.member_id) ?? new Set<number>();
    current.add(permission.permission_id);
    permissionIdsByMember.set(permission.member_id, current);
  }
  const { data: permissionRows, error: permissionRowsError } = await db.from("permissions").select("id,key");
  if (permissionRowsError) throw new Error("Impossible de charger le catalogue des permissions.");
  const permissionIdByKey = new Map(((permissionRows ?? []) as Array<{ id: number; key: string }>).map((permission) => [permission.key, permission.id]));

  return <div className="space-y-5">
    <header className="sa-page-heading"><div><h1>Mon équipe</h1><p>Gère uniquement les collaborateurs rattachés à ton compte Admin.</p></div></header>
    <section className="sa-reference-card space-y-3">
      <div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><ShieldCheck size={18}/>Séparation des accès</h2></div>
      <p className="text-xs leading-relaxed text-[#667085]">Chaque collaborateur utilise son propre compte Revant et son propre mot de passe. Aucun identifiant, aucune clé et aucune session du Super Admin ne sont partagés. Les accès financiers, retraits, KYC, journaux d’audit et paramètres globaux ne peuvent pas être attribués depuis cet espace.</p>
      <div className="flex items-center gap-2 rounded-lg bg-[#F4F5F7] p-3 text-[11px] text-[#475467]"><Lock size={15}/> Les permissions restent limitées à celles de ton propre rôle Admin.</div>
    </section>
    <section className="sa-reference-card space-y-4">
      <div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><UserPlus size={18}/>Ajouter un collaborateur</h2><span className="text-[11px] text-[#667085]">{eligibleUsers.length} compte(s) éligible(s)</span></div>
      <p className="text-xs text-[#667085]">Sélectionne un compte Revant existant. Le collaborateur se connectera ensuite avec ses propres identifiants habituels.</p>
      {eligibleUsers.length === 0 ? <p className="rounded-xl bg-[#F4F5F7] p-4 text-xs text-[#667085]">Aucun compte éligible disponible dans l’annuaire actuel.</p> : <form action={addAdminTeamMemberAction} className="space-y-4">
        <label className="grid gap-1.5 text-xs font-semibold text-[#344054]">Compte Revant<select name="userId" required className="sa-filter-input w-full">{eligibleUsers.map((user) => <option key={user.id} value={user.id}>{labelFor(user)}</option>)}</select></label>
        <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"><legend className="mb-2 text-xs font-semibold text-[#344054]">Permissions à attribuer</legend>{PERMISSIONS.map((permission) => <label key={permission.key} className="flex items-center gap-2 rounded-lg border border-[#EAECF0] p-3 text-[11px] text-[#475467]"><input type="checkbox" name="permissionKeys" value={permission.key} defaultChecked={permission.key === "users.view"} className="accent-[#FF914D]"/>{permission.label}</label>)}</fieldset>
        <button type="submit" className="sa-primary-button inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold"><UserPlus size={15}/>Ajouter à mon équipe</button>
      </form>}
    </section>
    <section className="sa-reference-card space-y-4">
      <div className="sa-reference-section-title"><h2 className="flex items-center gap-2"><UsersRound size={18}/>Collaborateurs de mon équipe</h2><span className="text-[11px] text-[#667085]">{members.length} membre(s)</span></div>
      {members.length === 0 ? <p className="py-8 text-center text-xs text-[#667085]">Ton équipe ne contient encore aucun collaborateur.</p> : <div className="space-y-3">{members.map((member) => {
        const profile = profileById.get(member.user_id);
        const directoryUser = directory.find((user) => user.id === member.user_id);
        const displayName = profile?.display_name || [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || labelFor(directoryUser ?? { id: member.user_id, email: null, phone: null });
        const selectedIds = permissionIdsByMember.get(member.id) ?? new Set<number>();
        return <article key={member.id} className="rounded-xl border border-[#E7E9EE] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><strong className="block text-xs text-[#344054]">{displayName}</strong><span className="text-[10px] text-[#667085]">{directoryUser ? labelFor(directoryUser) : member.user_id}</span></div><span className={"rounded-full px-2.5 py-1 text-[10px] font-semibold "+(member.status === "active" ? "bg-[#E8F7EF] text-[#167447]" : "bg-[#FDECEC] text-[#B42318]")}>{member.status === "active" ? "Actif" : "Suspendu"}</span></div>
          <form action={updateAdminTeamMemberPermissionsAction} className="space-y-3"><input type="hidden" name="memberId" value={member.id}/><fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{PERMISSIONS.map((permission) => <label key={permission.key} className="flex items-center gap-2 rounded-lg border border-[#EAECF0] p-2.5 text-[10px] text-[#475467]"><input type="checkbox" name="permissionKeys" value={permission.key} defaultChecked={permissionIdByKey.has(permission.key) && selectedIds.has(permissionIdByKey.get(permission.key)!)} className="accent-[#FF914D]"/>{permission.label}</label>)}</fieldset><button type="submit" className="sa-outline-button">Enregistrer les permissions</button></form>
          <div className="mt-3 flex flex-wrap gap-2 border-t border-[#EAECF0] pt-3"><form action={setAdminTeamMemberStatusAction} className="flex items-center gap-2"><input type="hidden" name="memberId" value={member.id}/><input type="hidden" name="status" value={member.status === "active" ? "suspended" : "active"}/><button type="submit" className="sa-outline-button">{member.status === "active" ? "Suspendre l’accès" : "Réactiver l’accès"}</button></form><form action={removeAdminTeamMemberAction}><input type="hidden" name="memberId" value={member.id}/><button type="submit" className="inline-flex items-center gap-1.5 rounded-lg border border-[#F2C7C7] px-3 py-2 text-[11px] font-semibold text-[#B42318]"><UserX size={13}/>Retirer de l’équipe</button></form></div>
        </article>;
      })}</div>}
    </section>
  </div>;
}
