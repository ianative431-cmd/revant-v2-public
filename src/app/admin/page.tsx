import Workspace from "./analytics/Workspace";
import Link from "./CoreNavLink";
import Signature from "./Signature";
import {
  Users,
  Store,
  Package,
  ShoppingBag,
  ArrowUpRight,
  ChartSpline,
  Palette,
  Megaphone,
  MessagesSquare,
  type LucideIcon,
} from "lucide-react";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAdminOverviewStats } from "@/server/admin/stats";
import { getAdminFinanceSnapshot } from "@/server/admin/finance";
import { getAllProductsForAdmin } from "@/server/admin/products-admin";
import { buildRecentRevenueSeries } from "@/server/admin/dashboard";
import { getCurrentUserRole, hasPermission, requirePermission } from "@/server/auth/roles";
import DashboardOverviewCharts from "./DashboardOverviewCharts";

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  sub: string;
  href: string;
}) {
  return (
    <Link href={href} className="rv-total">
      <div>
        <span>
          <Icon size={19} />
        </span>
        <ArrowUpRight size={17} />
      </div>
      <p>{label}</p>
      <strong>{value.toLocaleString("fr-FR")}</strong>
      <small>{sub}</small>
    </Link>
  );
}

export default async function AdminDashboardPage() {
  const role = await getCurrentUserRole();
  if (role !== "super_admin") {
    const to = new Date();
    const from = new Date(to);
    from.setUTCDate(to.getUTCDate() - 6);
    from.setUTCHours(0, 0, 0, 0);
    return <Workspace home from={from} to={to} range="7d" />;
  }

  await requirePermission("users.view");
  const [canManageReports, canViewFinance, canViewProducts, canViewAudit, canViewKyc] = await Promise.all([
    hasPermission("support.manage"),
    hasPermission("finance.view"),
    hasPermission("products.view"),
    hasPermission("audit.view"),
    hasPermission("kyc.manage"),
  ]);

  const admin = createSupabaseAdminClient();
  const [stats, finance, products, audit] = await Promise.all([
    getAdminOverviewStats(),
    canViewFinance ? getAdminFinanceSnapshot() : Promise.resolve(null),
    canViewProducts ? getAllProductsForAdmin(5) : Promise.resolve([]),
    canViewAudit
      ? admin
          .from("audit_logs")
          .select("id,action,description,entity_type,created_at")
          .order("created_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: null, error: null }),
  ]);

  const revenue = finance ? buildRecentRevenueSeries(finance.payments) : [];
  const orders = stats.recentOrders.map((order) => ({
    id: order.id,
    number: order.orderNumber,
    status: order.status,
    amount: order.totalAmount,
    currency: order.currency,
    createdAt: order.createdAt,
  }));
  const productItems = products.map((product) => ({
    id: product.id,
    name: product.name,
    shop: product.shop?.name ?? "Boutique",
    price: product.base_price,
    currency: product.currency,
    status: product.status,
    image: product.images[0] ?? null,
  }));
  const activity = (audit.data ?? []).map((entry) => ({
    id: entry.id,
    action: entry.action,
    description: entry.description ?? "Action administrative",
    entity: entry.entity_type,
    createdAt: entry.created_at,
  }));

  return (
    <div className="revant-admin-dashboard rv-overview">
      <header className="rv-cover">
        <Signature />
        <div>
          <small>REVANT　 /　 SUPER ADMIN</small>
          <h1>Vue d’ensemble</h1>
          <time dateTime={new Date().toISOString()}>
            {new Intl.DateTimeFormat("fr-FR", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "Africa/Niamey",
            }).format(new Date())}
          </time>
          <nav aria-label="Pilotage">
            <Link href="/admin/analytics">
              <ChartSpline size={17} />
              Analyses
            </Link>
            <Link href="/admin/parametres">
              <Palette size={17} />
              Personnaliser
            </Link>
          </nav>
        </div>
      </header>
      <section aria-label="Chiffres clés" className="rv-totals">
        <StatCard
          icon={Users}
          label="Utilisateurs"
          value={stats.users}
          sub={
            stats.suspendedUsers.toLocaleString("fr-FR") +
            (stats.suspendedUsers > 1 ? " suspendus" : " suspendu")
          }
          href="/admin/utilisateurs"
        />
        <StatCard
          icon={Store}
          label="Boutiques"
          value={stats.shops}
          sub={stats.activeShops.toLocaleString("fr-FR") + (stats.activeShops > 1 ? " actives" : " active")}
          href="/admin/boutiques"
        />
        <StatCard
          icon={Package}
          label="Produits"
          value={stats.products}
          sub={stats.pendingProducts.toLocaleString("fr-FR") + " en attente"}
          href="/admin/produits"
        />
        <StatCard
          icon={ShoppingBag}
          label="Commandes"
          value={stats.orders}
          sub={stats.pendingOrders.toLocaleString("fr-FR") + " en cours"}
          href="/admin/commandes"
        />
      </section>
      <DashboardOverviewCharts
        showFinance={canViewFinance}
        showKyc={canViewKyc}
        revenue={revenue}
        products={productItems}
        orders={orders}
        activity={activity}
        tasks={{
          pendingOrders: stats.pendingOrders,
          openDisputes: stats.openDisputes,
          pendingKyc: stats.pendingKyc,
          openSupport: stats.openSupport,
        }}
      />
      <nav className="rv-studio-links" aria-label="Communication">
        <Link href="/admin/nexus">
          <Megaphone size={20} />
          Nexus · Studio marketing
          <ArrowUpRight size={16} />
        </Link>
        {canManageReports && (
          <Link href="/admin/avis">
            <MessagesSquare size={20} />
            Avis et signalements
            <ArrowUpRight size={16} />
          </Link>
        )}
      </nav>
    </div>
  );
}
