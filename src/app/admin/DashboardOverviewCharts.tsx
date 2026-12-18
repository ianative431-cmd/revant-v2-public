"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";

type RevenuePoint = { label: string; amount: number };
type ProductItem = { id: string; name: string; shop: string; price: number; currency: string; status: string; image: string | null };
type OrderItem = { id: string; number: string; status: string; amount: number; currency: string; createdAt: string };
type ActivityItem = { id: string; action: string; description: string; entity: string; createdAt: string };

const RevenueLineChart = dynamic(() => import("./RevenueLineChart"), {
  ssr: false,
  loading: () => (
    <div className="flex h-56 items-center justify-center text-xs text-brand-muted" aria-label="Chargement du graphique">
      Préparation du graphique…
    </div>
  ),
});

function Panel({
  title,
  href,
  linkLabel,
  children,
  className = "",
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`revant-admin-panel rounded-2xl p-4 shadow-sm ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="revant-admin-panel-title text-sm font-semibold">{title}</h2>
        {href && (
          <Link href={href} className="revant-admin-panel-link text-[11px] font-medium hover:underline">
            {linkLabel ?? "Voir tout"}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export default function DashboardOverviewCharts({
  showFinance,showKyc,
  revenue,
  products,
  orders,
  activity,
  tasks,
}: {
  showFinance:boolean;showKyc:boolean;
  revenue: RevenuePoint[];
  products: ProductItem[];
  orders: OrderItem[];
  activity: ActivityItem[];
  tasks: { pendingOrders: number; openDisputes: number; pendingKyc: number; openSupport: number };
}) {
  const taskItems = [
    { label: "Commandes en attente", value: tasks.pendingOrders, href: "/admin/commandes" },
    { label: "Litiges ouverts", value: tasks.openDisputes, href: "/admin/litiges" },
    ...(showKyc?[{ label: "KYC en attente", value: tasks.pendingKyc, href: "/admin/kyc" }]:[]),
    { label: "Support ouvert", value: tasks.openSupport, href: "/admin/messages" },
  ];

  return (
    <div className="space-y-4">
      <div className={showFinance?"grid gap-4 xl:grid-cols-[1.55fr_1fr]":"grid gap-4"}>
        {showFinance&&<Panel title="Évolution des paiements réglés" href="/admin/finance" linkLabel="Voir les finances">
          <p className="revant-admin-muted-text mb-2 text-[11px]">Revenus confirmés en XOF — 30 derniers jours</p>
          {revenue.length === 0 ? (
            <p className="revant-admin-muted-text py-14 text-center text-xs">Aucun paiement réglé en XOF sur cette période.</p>
          ) : (
            <RevenueLineChart data={revenue} />
          )}
        </Panel>}

        <Panel title="À traiter" href="/admin/commandes" linkLabel="Ouvrir les opérations">
          <div className="grid grid-cols-2 gap-3">
            {taskItems.map((item) => (
              <Link href={item.href} key={item.label} className="revant-admin-task rounded-xl p-3 transition-colors">
                <p className="revant-admin-task-label text-[11px]">{item.label}</p>
                <p className="revant-admin-task-value mt-1 text-2xl font-semibold tabular-nums">
                  {item.value.toLocaleString("fr-FR")}
                </p>
              </Link>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Produits récents" href="/admin/produits" linkLabel="Catalogue">
          <div className="space-y-3">
            {products.length === 0 ? (
              <p className="revant-admin-muted-text py-8 text-center text-xs">Aucun produit enregistré.</p>
            ) : (
              products.map((product) => (
                <div key={product.id} className="flex items-center gap-3">
                  <div className="revant-admin-product-placeholder relative h-12 w-12 shrink-0 overflow-hidden rounded-xl">
                    {product.image ? (
                      <Image src={product.image} alt={product.name} fill sizes="48px" unoptimized className="object-cover" />
                    ) : (
                      <span className="revant-admin-product-initial flex h-full items-center justify-center text-sm font-semibold">
                        {product.name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="revant-admin-primary-text truncate text-xs font-semibold">{product.name}</p>
                    <p className="revant-admin-muted-text mt-0.5 truncate text-[10px]">{product.shop} · {product.status}</p>
                  </div>
                  <p className="revant-admin-primary-text shrink-0 text-xs font-semibold tabular-nums">
                    {product.price.toLocaleString("fr-FR")} {product.currency}
                  </p>
                </div>
              ))
            )}
          </div>
        </Panel>

        <Panel title="Commandes récentes" href="/admin/commandes" linkLabel="Toutes les commandes">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[400px] text-left text-xs">
              <thead className="revant-admin-muted-text">
                <tr>
                  <th className="pb-2 font-medium">Référence</th>
                  <th className="pb-2 font-medium">Statut</th>
                  <th className="pb-2 text-right font-medium">Montant</th>
                  <th className="pb-2 text-right font-medium">Date</th>
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 ? (
                  <tr><td colSpan={4} className="revant-admin-muted-text py-8 text-center">Aucune commande pour le moment.</td></tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id} className="revant-admin-row-divider border-t">
                      <td className="revant-admin-primary-text py-3 font-medium">{order.number}</td>
                      <td className="revant-admin-muted-text py-3">{order.status}</td>
                      <td className="revant-admin-primary-text py-3 text-right tabular-nums">
                        {order.amount.toLocaleString("fr-FR")} {order.currency}
                      </td>
                      <td className="revant-admin-muted-text py-3 text-right">
                        {new Date(order.createdAt).toLocaleDateString("fr-FR")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Panel title="Activité récente de l’équipe" href="/admin/securite" linkLabel="Journal de sécurité">
        <div className="space-y-3">
          {activity.length === 0 ? (
            <p className="revant-admin-muted-text py-5 text-xs">Aucune activité enregistrée.</p>
          ) : (
            activity.map((entry) => (
              <div key={entry.id} className="revant-admin-row-divider flex items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0">
                <div className="min-w-0">
                  <p className="revant-admin-primary-text text-xs font-medium">{entry.description || entry.action}</p>
                  <p className="revant-admin-muted-text mt-0.5 text-[10px]">{entry.entity} · {entry.action}</p>
                </div>
                <time className="revant-admin-muted-text shrink-0 text-[10px]">
                  {new Date(entry.createdAt).toLocaleString("fr-FR")}
                </time>
              </div>
            ))
          )}
        </div>
      </Panel>
    </div>
  );
}
