import { getAdminFinanceSnapshot, getCommissionPercent } from "@/server/admin/finance";
import { getAllShopsForAdmin } from "@/server/admin/shops-admin";
import FinanceDashboard from "./FinanceDashboard";
import { hasAdminAccessIdentity } from "@/server/auth/admin-access";
import { getCurrentUserRoles, hasPermission, requirePermission } from "@/server/auth/roles";

/**
 * Page serveur : ne fait que charger les vraies données (aucune donnée
 * simulée) et les transmettre au tableau de bord client, qui gère les
 * filtres (période, recherche) et les graphiques. Les sections avec
 * actions réelles (commission, retraits) restent des Server Actions
 * classiques, rendues par FinanceDashboard.
 */
export default async function AdminFinancePage() {
  const user = await requirePermission("finance.view");
  const [canManageSettings, canManagePayouts, roles, bound] = await Promise.all([
    hasPermission("settings.manage"),
    hasPermission("payouts.manage"),
    getCurrentUserRoles(),
    hasAdminAccessIdentity(user.id),
  ]);
  const [snapshot, commissionPercent, shops] = await Promise.all([
    getAdminFinanceSnapshot(),
    canManageSettings ? getCommissionPercent().catch(() => null) : null,
    getAllShopsForAdmin(),
  ]);

  const canReadPayouts = roles.includes("super_admin") || (!roles.includes("associate") && !bound);
  return (
    <FinanceDashboard
      nowMs={new Date().getTime()}
      summary={snapshot.summary}
      rule={snapshot.rule}
      providers={snapshot.providers}
      payments={snapshot.payments}
      payouts={canReadPayouts ? snapshot.payouts : []}
      canReadPayouts={canReadPayouts}
      commissionPercent={commissionPercent}
      canManageSettings={canManageSettings}
      canManagePayouts={canManagePayouts}
      shops={shops.map((s) => ({ status: s.status, createdAt: s.created_at }))}
    />
  );
}
