import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { workspaceRoles } from "@/server/admin/workspace-roles";
import { canViewReferrals } from "@/content/admin/workspace";
import { redirect } from "next/navigation";
import Link from "next/link";
import { requireAdmin, getCurrentUserRole, getCurrentUserPermissions } from "@/server/auth/roles";
import AdminDataTable from "../_components/AdminDataTable";

export const dynamic = "force-dynamic";

const labels = {
  pending: "En attente",
  qualified: "Qualifié",
  rewarded: "Récompensé",
  expired: "Expiré",
  rejected: "Refusé",
};
const size = 25;
export default async function AdminParrainagesPage({
  searchParams,
}: {
  searchParams: Promise<{ statut?: string; code?: string; page?: string }>;
}) {
  const user = await requireAdmin();
  const role = await getCurrentUserRole();
  const [keys, profiles] =
    role === "admin" ? await Promise.all([getCurrentUserPermissions(), workspaceRoles(user.id)]) : [[], []];
  if (!canViewReferrals(role, keys, profiles)) redirect("/admin");
  const params = await searchParams;
  const status = Object.keys(labels).find((k) => k === params.statut) as keyof typeof labels | undefined;
  const code = String(params.code ?? "")
    .trim()
    .slice(0, 100);
  const page = Math.max(1, Math.min(1000000, Number.parseInt(params.page ?? "1", 10) || 1));
  const url = (n: number) =>
    "/admin/parrainages?" + new URLSearchParams({ page: String(n), statut: status ?? "", code });
  let query = createSupabaseAdminClient()
    .from("referrals")
    .select(
      "id,referrer_id,referred_user_id,referral_code,status,reward_amount,currency,created_at,qualified_at,rewarded_at",
      { count: "exact" },
    );
  if (status) query = query.eq("status", status);
  if (code) query = query.eq("referral_code", code);
  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * size, page * size - 1);
  if (error) throw new Error("Impossible de charger les parrainages.");
  const pages = Math.max(1, Math.ceil((count ?? 0) / size));
  if (page > pages) redirect(url(pages));
  const rows = (data ?? []).map((item) => ({
    id: item.id.slice(0, 8),
    parrain: item.referrer_id.slice(0, 8),
    invité: item.referred_user_id ? item.referred_user_id.slice(0, 8) : "En attente",
    code: item.referral_code,
    statut: labels[item.status] ?? item.status,
    récompense: `${Number(item.reward_amount).toLocaleString("fr-FR")} ${item.currency}`,
    créé: new Date(item.created_at).toLocaleString("fr-FR"),
    qualifié: item.qualified_at ? new Date(item.qualified_at).toLocaleString("fr-FR") : null,
    récompensé: item.rewarded_at ? new Date(item.rewarded_at).toLocaleString("fr-FR") : null,
  }));
  return (
    <section className="space-y-5">
      <header className="sa-page-heading">
        <h1>Parrainages</h1>
        <p>Suivi des invitations et des récompenses. Cette page ne déclenche aucun versement.</p>
      </header>
      <form className="sa-panel flex flex-wrap gap-3 items-end p-4" key={url(1)}>
        <label className="grid gap-2 text-sm flex-1">
          Code de parrainage
          <input
            name="code"
            defaultValue={code}
            className="sa-filter-input"
            placeholder="Code exact"
            maxLength={100}
          />
        </label>
        <label className="grid gap-2 text-sm">
          Statut
          <select name="statut" className="sa-filter-input" defaultValue={status ?? ""}>
            <option value="">Tous les statuts</option>
            {Object.entries(labels).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <button className="sa-primary-button">Filtrer</button>
        <Link className="sa-outline-button" href="/admin/parrainages">
          Réinitialiser
        </Link>
      </form>
      <div className="rv-row">
        <strong>
          {count ?? 0} résultat{count === 1 ? "" : "s"}
        </strong>
        <span>
          Page {page} sur {pages}
        </span>
      </div>
      <AdminDataTable
        emptyLabel={code || status
          ? "Aucun parrainage avec ces critères. Réinitialise les filtres pour revoir toute la liste."
          : "Aucun parrainage enregistré. Les inscriptions avec un code de parrainage apparaîtront ici."}
        rows={rows}
        columns={[
          { key: "id", label: "Parrainage" },
          { key: "parrain", label: "Parrain" },
          { key: "invité", label: "Invité" },
          { key: "code", label: "Code" },
          { key: "statut", label: "Statut" },
          { key: "récompense", label: "Récompense" },
          { key: "créé", label: "Créé le" },
          { key: "qualifié", label: "Qualifié le" },
          { key: "récompensé", label: "Récompensé le" },
        ]}
      />
      <nav className="rv-row" aria-label="Pagination">
        {page > 1 && (
          <Link className="rv-quiet" href={url(page - 1)}>
            Précédente
          </Link>
        )}
        {page < pages && (
          <Link className="rv-quiet" href={url(page + 1)}>
            Suivante
          </Link>
        )}
      </nav>
    </section>
  );
}
