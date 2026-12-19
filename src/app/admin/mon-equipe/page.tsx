import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import ManualAdmin from "../equipe/ManualAdmin";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requireSuperAdmin } from "@/server/auth/roles";
import { requireAdminTeamOwner, getCurrentUserPermissions } from "@/server/auth/roles";
import AdminTeamInviteComposer from "./AdminTeamInviteComposer";
import {
  updateAdminTeamMemberPermissionsAction,
  setAdminTeamMemberStatusAction,
  removeAdminTeamMemberAction,
  revokeAdminTeamInviteAction,
} from "./actions";
import { UsersRound, ShieldCheck, Lock, UserX, MailCheck } from "lucide-react";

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
  { key: "marketing.manage", label: "Gérer le marketing" },
] as const;

const labelFor = (user: { email: string | null; phone: string | null; id: string }) =>
  user.email ?? user.phone ?? `Compte ${user.id.slice(0, 8)}`;

type Query = PromiseLike<{ data: unknown; error: { message: string } | null }> & {
  eq: (column: string, value: unknown) => Query;
  in: (column: string, values: unknown[]) => Query;
  order: (column: string, options?: { ascending?: boolean }) => Query;
  maybeSingle: () => Query;
};

export default async function AdminMyTeamPage({
  searchParams,
}: {
  searchParams: Promise<{ responsable?: string }>;
}) {
  const { responsable } = await searchParams;
  const owner = responsable
    ? await requireSuperAdmin().then(() => ({ id: responsable }))
    : await requireAdminTeamOwner();
  if (!/^[a-f0-9-]{36}$/i.test(owner.id)) notFound();
  const db = createSupabaseAdminClient() as unknown as {
    from: (table: string) => { select: (columns: string) => Query };
  };
  const [teamResult, identityResult, catalog, base, overrides] = await Promise.all([
    db.from("admin_teams").select("id").eq("owner_user_id", owner.id).maybeSingle(),
    db
      .from("admin_access_identities")
      .select("username,username_normalized,active,workspace_roles")
      .eq("user_id", owner.id)
      .maybeSingle(),
    db.from("permissions").select("id,key"),
    responsable ? db.from("role_permissions").select("permission_id").eq("role", "admin") : null,
    responsable
      ? db.from("admin_user_permission_overrides").select("permission_id,granted").eq("user_id", owner.id)
      : null,
  ]);
  if (identityResult.error || catalog.error || base?.error || overrides?.error)
    throw new Error("Accès indisponibles");
  const identity = identityResult.data as {
    username: string;
    username_normalized: string;
    active: boolean;
    workspace_roles?: string[];
  } | null;
  const manual =
    identity?.active &&
    identity.username_normalized.startsWith("adm:") &&
    !identity.workspace_roles?.includes("member");
  const permissions = catalog.data as { id: number; key: string }[];
  const inherited = new Set(((base?.data ?? []) as { permission_id: number }[]).map((r) => r.permission_id));
  const exceptions = new Map(
    ((overrides?.data ?? []) as { permission_id: number; granted: boolean }[]).map((r) => [
      r.permission_id,
      r.granted,
    ]),
  );
  const ownerPermissionKeys = new Set(
    responsable
      ? permissions.filter((p) => exceptions.get(p.id) ?? inherited.has(p.id)).map((p) => p.key)
      : await getCurrentUserPermissions(),
  );
  if (responsable && (!manual || !ownerPermissionKeys.has("team.manage"))) notFound();
  const availablePermissions = PERMISSIONS.filter((p) => ownerPermissionKeys.has(p.key));
  const { data: teamData, error: teamError } = teamResult;
  if (teamError) throw new Error("Impossible de charger ton équipe Admin.");
  const team = teamData as { id: string } | null;

  let members: Array<{ id: string; user_id: string; status: "active" | "suspended"; created_at: string }> =
    [];
  let teamPermissions: Array<{ member_id: string; permission_id: number }> = [];
  let invites: Array<{
    id: string;
    email: string;
    status: string;
    expires_at: string;
    created_at: string;
    permission_keys: string[];
  }> = [];
  if (team) {
    const { data, error } = await db
      .from("admin_team_members")
      .select("id,user_id,status,created_at")
      .eq("team_id", team.id)
      .order("created_at", { ascending: false });
    if (error) throw new Error("Impossible de charger les membres de ton équipe.");
    members = (data ?? []) as typeof members;
    if (members.length) {
      const { data: permissionData, error: permissionError } = await db
        .from("admin_team_permissions")
        .select("member_id,permission_id")
        .in(
          "member_id",
          members.map((member) => member.id),
        );
      if (permissionError) throw new Error("Impossible de charger les permissions de l’équipe.");
      teamPermissions = (permissionData ?? []) as typeof teamPermissions;
    }
    const { data: inviteData, error: inviteError } = await db
      .from("admin_team_invites")
      .select("id,email,status,expires_at,created_at,permission_keys")
      .eq("team_id", team.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false });
    if (inviteError) throw new Error("Impossible de charger les invitations de ton équipe.");
    invites = (inviteData ?? []) as typeof invites;
  }

  const userIds = members.map((member) => member.user_id);
  let profiles: Array<{
    id: string;
    display_name: string | null;
    first_name: string | null;
    last_name: string | null;
  }> = [];
  if (userIds.length) {
    const { data, error } = await db
      .from("profiles")
      .select("id,display_name,first_name,last_name")
      .in("id", userIds);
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
  const permissionRows = permissions;
  const permissionIdByKey = new Map(
    ((permissionRows ?? []) as Array<{ id: number; key: string }>).map((permission) => [
      permission.key,
      permission.id,
    ]),
  );

  const memberKeys = userIds.length
    ? await db.from("admin_access_identities").select("user_id,workspace_roles").in("user_id", userIds)
    : null;
  if (memberKeys?.error) throw new Error("Accès indisponibles");
  const manualIds = new Set(
    ((memberKeys?.data ?? []) as { user_id: string; workspace_roles?: string[] }[])
      .filter((x) => x.workspace_roles?.includes("member"))
      .map((x) => x.user_id),
  );
  const accounts = members.map((m) => ({
    user_id: m.user_id,
    username: profileById.get(m.user_id)?.display_name || "Membre " + m.user_id.slice(0, 8),
    active: m.status === "active",
    manual: manualIds.has(m.user_id),
    roles: availablePermissions
      .filter((p) => permissionIdsByMember.get(m.id)?.has(permissionIdByKey.get(p.key)!))
      .map((p) => p.key),
  }));
  return (
    <div className="space-y-5">
      {manual && identity ? (
        <>
          <header className="rv-title">
            <div>
              <small>COLLABORATION</small>
              <h1>{responsable ? "Équipe de " + identity.username : "Mon équipe"}</h1>
              <p>
                {members.length} {members.length > 1 ? "membres" : "membre"} ·{" "}
                {members.filter((m) => m.status === "active").length} en activité
              </p>
            </div>
            {responsable && (
              <Link className="rv-quiet" href="/admin/equipe">
                Administrateurs
              </Link>
            )}
          </header>
          <ManualAdmin
            accounts={accounts}
            team={{
              id: owner.id,
              allowed: availablePermissions.map((p) => p.key),
              supervised: !!responsable,
            }}
          />
        </>
      ) : (
        <>
          <header className="sa-page-heading">
            <div>
              <h1>Mon équipe</h1>
              <p>Gère uniquement les collaborateurs rattachés à ton compte Admin.</p>
            </div>
          </header>
          <section className="sa-reference-card space-y-3">
            <div className="sa-reference-section-title">
              <h2 className="flex items-center gap-2">
                <ShieldCheck size={18} />
                Séparation des accès
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-[#667085]">
              Chaque collaborateur utilise son propre compte Revant et son propre mot de passe. Aucun
              identifiant, aucune clé et aucune session du Super Admin ne sont partagés. Les accès financiers,
              retraits, KYC, journaux d’audit et paramètres globaux ne peuvent pas être attribués depuis cet
              espace.
            </p>
            <div className="flex items-center gap-2 rounded-lg bg-[#F4F5F7] p-3 text-[11px] text-[#475467]">
              <Lock size={15} /> Les permissions restent limitées à celles de ton propre rôle Admin.
            </div>
          </section>
          <section className="sa-reference-card space-y-4">
            <div className="sa-reference-section-title">
              <h2 className="flex items-center gap-2">
                <MailCheck size={18} />
                Inviter un collaborateur
              </h2>
              <span className="text-[11px] text-[#667085]">Lien à usage unique</span>
            </div>
            <p className="text-xs leading-relaxed text-[#667085]">
              Saisis son adresse e-mail et choisis ses droits. Revant crée un lien valable 24 heures. Le
              collaborateur doit se connecter ou créer son propre compte, vérifier cette adresse, puis
              accepter l’invitation.
            </p>
            <AdminTeamInviteComposer permissions={availablePermissions} />
          </section>
        </>
      )}
      {!responsable && invites.length > 0 && (
        <section className="sa-reference-card space-y-4">
          <div className="sa-reference-section-title">
            <h2 className="flex items-center gap-2">
              <MailCheck size={18} />
              Invitations en attente
            </h2>
            <span className="text-[11px] text-[#667085]">{invites.length} invitation(s)</span>
          </div>
          <div className="space-y-2">
            {invites.map((invite) => {
              const expiresLabel = new Intl.DateTimeFormat("fr-FR", {
                dateStyle: "short",
                timeStyle: "short",
              }).format(new Date(invite.expires_at));
              return (
                <article
                  key={invite.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E9EE] p-3"
                >
                  <div className="min-w-0">
                    <strong className="block break-all text-xs text-[#344054]">{invite.email}</strong>
                    <span className="text-[10px] text-[#667085]">{"Expire le " + expiresLabel}</span>
                    <p className="mt-1 text-[10px] text-[#667085]">{invite.permission_keys.join(" · ")}</p>
                  </div>
                  <form action={revokeAdminTeamInviteAction}>
                    <input type="hidden" name="inviteId" value={invite.id} />
                    <button type="submit" className="sa-outline-button">
                      Révoquer
                    </button>
                  </form>
                </article>
              );
            })}
          </div>
        </section>
      )}
      {!manual && (
        <section className="sa-reference-card space-y-4">
          <div className="sa-reference-section-title">
            <h2 className="flex items-center gap-2">
              <UsersRound size={18} />
              Collaborateurs de mon équipe
            </h2>
            <span className="text-[11px] text-[#667085]">{members.length} membre(s)</span>
          </div>
          {members.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#667085]">
              Ton équipe ne contient encore aucun collaborateur.
            </p>
          ) : (
            <div className="space-y-3">
              {members.map((member) => {
                const profile = profileById.get(member.user_id);
                const directoryUser = { id: member.user_id, email: null, phone: null };
                const displayName =
                  profile?.display_name ||
                  [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
                  labelFor(directoryUser ?? { id: member.user_id, email: null, phone: null });
                const selectedIds = permissionIdsByMember.get(member.id) ?? new Set<number>();
                return (
                  <article key={member.id} className="rounded-xl border border-[#E7E9EE] p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong className="block text-xs text-[#344054]">{displayName}</strong>
                        <span className="text-[10px] text-[#667085]">
                          {directoryUser ? labelFor(directoryUser) : member.user_id}
                        </span>
                      </div>
                      <span
                        className={
                          "rounded-full px-2.5 py-1 text-[10px] font-semibold " +
                          (member.status === "active"
                            ? "bg-[#E8F7EF] text-[#167447]"
                            : "bg-[#FDECEC] text-[#B42318]")
                        }
                      >
                        {member.status === "active" ? "Actif" : "Suspendu"}
                      </span>
                    </div>
                    <form action={updateAdminTeamMemberPermissionsAction} className="space-y-3">
                      <input type="hidden" name="memberId" value={member.id} />
                      <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {availablePermissions.map((permission) => (
                          <label
                            key={permission.key}
                            className="flex items-center gap-2 rounded-lg border border-[#EAECF0] p-2.5 text-[10px] text-[#475467]"
                          >
                            <input
                              type="checkbox"
                              name="permissionKeys"
                              value={permission.key}
                              defaultChecked={
                                permissionIdByKey.has(permission.key) &&
                                selectedIds.has(permissionIdByKey.get(permission.key)!)
                              }
                              className="accent-[#FF914D]"
                            />
                            {permission.label}
                          </label>
                        ))}
                      </fieldset>
                      <button type="submit" className="sa-outline-button">
                        Enregistrer les permissions
                      </button>
                    </form>
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-[#EAECF0] pt-3">
                      <form action={setAdminTeamMemberStatusAction} className="flex items-center gap-2">
                        <input type="hidden" name="memberId" value={member.id} />
                        <input
                          type="hidden"
                          name="status"
                          value={member.status === "active" ? "suspended" : "active"}
                        />
                        <button type="submit" className="sa-outline-button">
                          {member.status === "active" ? "Suspendre l’accès" : "Réactiver l’accès"}
                        </button>
                      </form>
                      <form action={removeAdminTeamMemberAction}>
                        <input type="hidden" name="memberId" value={member.id} />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#F2C7C7] px-3 py-2 text-[11px] font-semibold text-[#B42318]"
                        >
                          <UserX size={13} />
                          Retirer de l’équipe
                        </button>
                      </form>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
