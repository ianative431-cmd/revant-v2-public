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
    <section className={`rounded-2xl border border-brand-border bg-brand-surface p-4 shadow-sm ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-brand-text">{title}</h2>
        {href && (
          <Link href={href} className="text-[11px] font-medium text-brand-accent hover:underline">
            {linkLabel ?? "Voir tout"}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export default function DashboardOverviewCharts({
  revenue,
  products,
  orders,
  activity,
  tasks,
}: {
  revenue: RevenuePoint[];
  products: ProductItem[];
  orders: OrderItem[];
  activity: ActivityItem[];
  tasks: { pendingOrders: number; openDisputes: number; pendingKyc: number; openSupport: number };
}) {
  const taskItems = [
    { label: "Commandes en attente", value: tasks.pendingOrders, href: "/admin/commandes" },
    { label: "Litiges ouverts", value: tasks.openDisputes, href: "/admin/litiges" },
    { label: "KYC en attente", value: tasks.pendingKyc, href: "/admin/kyc" },
    { label: "Support ouvert", value: tasks.openSupport, href: "/admin/messages" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <Panel title="Évolution des paiements réglés" href="/admin/finance" linkLabel="Voir les finances">
          <p className="mb-2 text-[11px] text-brand-muted">Revenus confirmés en XOF — 30 derniers jours</p>
          {revenue.length === 0 ? (
            <p className="py-14 text-center text-xs text-brand-muted">Aucun paiement réglé en XOF sur cette période.</p>
          ) : (
            <RevenueLineChart data={revenue} />
          )}
        </Panel>

        <Panel title="À traiter" href="/admin/commandes" linkLabel="Ouvrir les opérations">
          <div className="grid grid-cols-2 gap-3">
            {taskItems.map((item) => (
              <Link
                href={item.href}
                key={item.label}
                className="rounded-xl border border-brand-border bg-brand-surface-soft p-3 transition-colors hover:border-brand-accent/50 hover:bg-brand-surface-raised"
              >
                <p className="text-[11px] text-brand-muted">{item.label}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-brand-text">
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
              <p className="py-8 text-center text-xs text-brand-muted">Aucun produit enregistré.</p>
            ) : (
              products.map((product) => (
                <div key={product.id} className="flex items-center gap-3">
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-brand-surface-soft">
                    {product.image ? (
                      <Image src={product.image} alt={product.name} fill sizes="48px" unoptimized className="object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-sm font-semibold text-brand-accent">
                        {product.name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-brand-text">{product.name}</p>
                    <p className="mt-0.5 truncate text-[10px] text-brand-muted">{product.shop} · {product.status}</p>
                  </div>
                  <p className="shrink-0 text-xs font-semibold tabular-nums text-brand-text">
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
              <thead className="text-brand-muted">
                <tr>
                  <th className="pb-2 font-medium">Référence</th>
                  <th className="pb-2 font-medium">Statut</th>
                  <th className="pb-2 text-right font-medium">Montant</th>
                  <th className="pb-2 text-right font-medium">Date</th>
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 ? (
                  <tr><td colSpan={4} className="py-8 text-center text-brand-muted">Aucune commande pour le moment.</td></tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id} className="border-t border-brand-border">
                      <td className="py-3 font-medium text-brand-text">{order.number}</td>
                      <td className="py-3 text-brand-muted">{order.status}</td>
                      <td className="py-3 text-right tabular-nums text-brand-text">
                        {order.amount.toLocaleString("fr-FR")} {order.currency}
                      </td>
                      <td className="py-3 text-right text-brand-muted">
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
            <p className="py-5 text-xs text-brand-muted">Aucune activité enregistrée.</p>
          ) : (
            activity.map((entry) => (
              <div key={entry.id} className="flex items-start justify-between gap-3 border-b border-brand-border pb-3 last:border-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-brand-text">{entry.description || entry.action}</p>
                  <p className="mt-0.5 text-[10px] text-brand-muted">{entry.entity} · {entry.action}</p>
                </div>
                <time className="shrink-0 text-[10px] text-brand-muted">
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
