"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, BookOpen, Boxes, Building2, CalendarDays, Download,
  Clock3, Globe2, Package, Search, ShieldAlert, ShoppingCart, Store, Users, Wallet, X,
  type LucideIcon,
} from "lucide-react";

type CountStatus = { status: string; count: number };
type TrendPoint = { day: string; users: number; shops: number; products: number; orders: number; payments: number };
type MoneyByCurrency = { currency: string; count: number; amount: number };
type CategoryMetric = { name: string; total: number; active: number };
type ShopMetric = { id: string; name: string; status: string; products: number; orderItems: number; city: string | null; country: string | null };
type ProductMetric = { id: string; name: string; status: string; price: number; currency: string; stock: number | null; category: string; shop: string };
type CountryMetric = { code: string; profiles: number; shops: number; total: number };
type CityMetric = { city: string; profiles: number; shops: number; total: number };
type ActivityMetric = { action: string; entity: string; createdAt: string };
type StatusGroups = { shops: CountStatus[]; products: CountStatus[]; orders: CountStatus[]; payments: CountStatus[]; deliveries: CountStatus[]; disputes: CountStatus[]; support: CountStatus[] };

export type AnalyticsSnapshot = {
  generatedAt: string;
  period: { from: string; to: string };
  kpis: {
    usersTotal: number; usersPeriod: number; usersPrevious: number; suspendedUsers: number;
    shopsTotal: number; activeShops: number; shopsPeriod: number; shopsPrevious: number;
    productsTotal: number; activeProducts: number; productsPeriod: number; productsPrevious: number;
    ordersTotal: number; ordersPeriod: number; ordersPrevious: number;
    paidPaymentsPeriod: number; paidPaymentsPrevious: number;
    reviewsTotal: number; averageRating: number | null; referralsTotal: number; referralsRewarded: number;
  };
  paymentsByCurrency: MoneyByCurrency[];
  trend: TrendPoint[];
  statuses: StatusGroups;
  categories: CategoryMetric[];
  products: ProductMetric[];
  shops: ShopMetric[];
  countries: CountryMetric[];
  cities: CityMetric[];
  activity: ActivityMetric[];
};

const AnalyticsCharts = dynamic(() => import("./AnalyticsCharts"), {
  ssr: false,
  loading: () => <div className="sa-panel flex h-72 items-center justify-center text-sm text-[var(--sa-muted)]">Chargement du graphique…</div>,
});

const formatCount = (value: number) => Number(value ?? 0).toLocaleString("fr-FR");
const formatMoney = (value: number, currency: string) => `${Number(value ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} ${currency}`;
const dateLabel = (value: string) => new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
function countryName(code: string) {
  try { return new Intl.DisplayNames(["fr"], { type: "region" }).of(code) ?? code; }
  catch { return code; }
}
const statusLabel = (status: string) => ({
  active: "Actif", pending: "En attente", draft: "Brouillon", rejected: "Rejeté", archived: "Archivé",
  suspended: "Suspendu", closed: "Fermé", confirmed: "Confirmée", processing: "En traitement",
  ready_for_delivery: "Prête à livrer", shipped: "Expédiée", delivered: "Livrée", cancelled: "Annulée",
  refunded: "Remboursée", disputed: "En litige", paid: "Réglé", authorized: "Autorisé",
  failed: "Échoué", partially_refunded: "Partiellement remboursé", unassigned: "Non affectée",
  assigned: "Affectée", picked_up: "Collectée", in_transit: "En transit", resolved_buyer: "Résolu · acheteur",
  resolved_seller: "Résolu · vendeur", under_review: "En examen", open: "Ouvert", rewarded: "Récompensé",
}[status] ?? status.replaceAll("_", " "));

function Panel({ title, description, children, accent = "blue", className = "" }: {
  title: string; description?: string; children: React.ReactNode; accent?: "blue" | "violet" | "teal" | "amber"; className?: string;
}) {
  return (
    <section className={`sa-panel sa-panel-${accent} ${className}`}>
      <div className="mb-4">
        <h2 className="text-base font-bold tracking-tight text-[var(--sa-text)]">{title}</h2>
        {description && <p className="mt-1 text-xs leading-relaxed text-[var(--sa-muted)]">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function MetricCard({ title, value, total, change, caption, icon: Icon, tone = "blue" }: {
  title: string; value: number; total: number; change: number; caption: string; icon: LucideIcon;
  tone?: "blue" | "violet" | "teal" | "amber";
}) {
  const positive = change > 0;
  return (
    <article className={`sa-kpi sa-kpi-${tone}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[var(--sa-muted)]">{title}</span>
        <span className="sa-kpi-icon"><Icon size={18} /></span>
      </div>
      <p className="mt-4 text-3xl font-extrabold tracking-tight tabular-nums text-[var(--sa-text)]">{formatCount(value)}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-[var(--sa-muted)]">{caption}</span>
        <span className={`sa-change ${change === 0 ? "sa-change-neutral" : positive ? "sa-change-up" : "sa-change-down"}`}>
          {change === 0 ? null : positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
          {formatCount(Math.abs(change))}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-[var(--sa-border)] pt-2 text-[10px] text-[var(--sa-muted)]">
        <span>Total enregistré</span><strong className="text-[var(--sa-text)]">{formatCount(total)}</strong>
      </div>
    </article>
  );
}

function StatusList({ title, items }: { title: string; items: CountStatus[] }) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  return (
    <div className="rounded-xl border border-[var(--sa-border)] p-3">
      <h3 className="mb-3 text-xs font-bold text-[var(--sa-text)]">{title}</h3>
      {items.length === 0 ? <p className="py-3 text-xs text-[var(--sa-muted)]">Aucune donnée enregistrée.</p> : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.status}>
              <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--sa-muted)]">{statusLabel(item.status)}</span>
                <strong className="tabular-nums text-[var(--sa-text)]">{formatCount(item.count)}</strong>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--sa-track)]">
                <div className="h-full rounded-full bg-[var(--sa-accent)]" style={{ width: `${total ? (item.count / total) * 100 : 0}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AnalyticsDashboard({ snapshot, range, fromDate, toDate }: {
  snapshot: AnalyticsSnapshot; range: string; fromDate: string; toDate: string;
}) {
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const query = search.trim().toLocaleLowerCase("fr");
  const filtered = useMemo(() => ({
    shops: snapshot.shops.filter((item) => [item.name, item.city ?? "", item.country ?? "", statusLabel(item.status)].join(" ").toLocaleLowerCase("fr").includes(query)),
    products: snapshot.products.filter((item) => [item.name, item.shop, item.category, statusLabel(item.status)].join(" ").toLocaleLowerCase("fr").includes(query)),
    categories: snapshot.categories.filter((item) => item.name.toLocaleLowerCase("fr").includes(query)),
    countries: snapshot.countries.filter((item) => [item.code, countryName(item.code)].join(" ").toLocaleLowerCase("fr").includes(query)),
    cities: snapshot.cities.filter((item) => item.city.toLocaleLowerCase("fr").includes(query)),
  }), [snapshot, query]);

  const { kpis } = snapshot;
  const tabs = [
    { id: "overview", label: "Vue générale", icon: BarChart3 },
    { id: "growth", label: "Croissance", icon: Activity },
    { id: "catalog", label: "Catalogue & boutiques", icon: Store },
    { id: "operations", label: "Opérations", icon: ShieldAlert },
    { id: "geography", label: "Géographie", icon: Globe2 },
    { id: "methodology", label: "Méthodologie", icon: BookOpen },
  ];
  const periodLabel = `${dateLabel(snapshot.period.from)} — ${dateLabel(snapshot.period.to)}`;

  const exportCsv = () => {
    const rows: Array<Array<string | number>> = [
      ["Section", "Indicateur", "Valeur", "Détail"],
      ["Période", "Du", fromDate, ""],
      ["Période", "Au", toDate, ""],
      ["Synthèse", "Utilisateurs sur la période", kpis.usersPeriod, `Total : ${kpis.usersTotal}`],
      ["Synthèse", "Boutiques créées", kpis.shopsPeriod, `Total : ${kpis.shopsTotal} · actives : ${kpis.activeShops}`],
      ["Synthèse", "Produits ajoutés", kpis.productsPeriod, `Total : ${kpis.productsTotal} · actifs : ${kpis.activeProducts}`],
      ["Synthèse", "Commandes créées", kpis.ordersPeriod, `Total : ${kpis.ordersTotal}`],
      ["Synthèse", "Paiements réglés", kpis.paidPaymentsPeriod, ""],
      ...snapshot.paymentsByCurrency.map((item) => ["Paiements", item.currency, item.amount, `${item.count} transaction(s)`]),
      ...filtered.products.map((item) => ["Produit", item.name, statusLabel(item.status), `${item.shop} · ${item.category} · ${item.price} ${item.currency} · stock : ${item.stock ?? "non renseigné"}`]),
      ...filtered.shops.map((item) => ["Boutique", item.name, statusLabel(item.status), `${item.products} produit(s) · ${item.orderItems} article(s) commandé(s)`]),
      ...filtered.categories.map((item) => ["Catégorie", item.name, item.total, `${item.active} produit(s) actif(s)`]),
      ...filtered.countries.map((item) => ["Pays", item.code, item.total, `${item.profiles} profil(s) · ${item.shops} boutique(s)`]),
      ...filtered.cities.map((item) => ["Ville", item.city, item.total, `${item.profiles} profil(s) · ${item.shops} boutique(s)`]),
    ];
    const csv = rows.map((row) => row.map((value) => {
      const raw = String(value ?? "");
      const safe = typeof value === "string" && /^[\\t\\r ]*[=+@-]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replaceAll('"', '""')}"`;
    }).join(";")).join("\\r\\n");
    const blob = new Blob(["\\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `revant-analytics-${fromDate}-${toDate}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="sa-analytics space-y-5">
      <header className="sa-hero">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-cyan-200">
              <span className="h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_14px_#67e8f9]" />
              REVANT · INTELLIGENCE CENTRALE
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white md:text-4xl">Analytique globale</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-blue-100/80">
              Une lecture consolidée de la marketplace : croissance, catalogue, paiements, opérations et présence géographique.
            </p>
          </div>
          <div className="rounded-xl border border-white/20 bg-slate-950/35 px-4 py-3 text-right backdrop-blur">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-100/65">Données actualisées</p>
            <p className="mt-1 text-sm font-bold text-white">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(snapshot.generatedAt))}</p>
            <p className="mt-1 text-[10px] text-blue-100/65">{periodLabel}</p>
          </div>
        </div>
        <div className="sa-hero-glow" aria-hidden="true" />
      </header>

      <section className="sa-filterbar">
        <form action="/admin/analytics" method="get" className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-[11px] font-semibold text-[var(--sa-muted)]">
            Période
            <select name="range" defaultValue={range} className="sa-input min-w-36">
              <option value="7d">7 derniers jours</option><option value="30d">30 derniers jours</option>
              <option value="90d">90 derniers jours</option><option value="365d">12 derniers mois</option>
              <option value="custom">Personnalisée</option>
            </select>
          </label>
          <label className="grid gap-1 text-[11px] font-semibold text-[var(--sa-muted)]">
            Du
            <input type="date" name="from" defaultValue={fromDate} className="sa-input" />
          </label>
          <label className="grid gap-1 text-[11px] font-semibold text-[var(--sa-muted)]">
            Au
            <input type="date" name="to" defaultValue={toDate} className="sa-input" />
          </label>
          <button type="submit" className="sa-primary-button"><CalendarDays size={15} /> Appliquer</button>
          <button type="button" onClick={exportCsv} className="sa-secondary-button"><Download size={15} /> Exporter CSV</button>
        </form>
        <label className="sa-searchbox">
          <Search size={17} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un produit, une boutique, une catégorie, un pays, une ville…" aria-label="Rechercher dans les données analytiques" />
          {search && <button type="button" onClick={() => setSearch("")} aria-label="Effacer la recherche"><X size={15} /></button>}
        </label>
      </section>

      <nav className="sa-tabs" aria-label="Sections analytiques">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => setActiveTab(id)} aria-pressed={activeTab === id} className={activeTab === id ? "is-active" : ""}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </nav>

      {activeTab === "overview" && (
        <>
          <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <MetricCard title="Utilisateurs" value={kpis.usersPeriod} total={kpis.usersTotal} change={kpis.usersPeriod - kpis.usersPrevious} caption="Nouveaux sur la période" icon={Users} tone="blue" />
            <MetricCard title="Boutiques créées" value={kpis.shopsPeriod} total={kpis.shopsTotal} change={kpis.shopsPeriod - kpis.shopsPrevious} caption={`${formatCount(kpis.activeShops)} actives au total`} icon={Store} tone="violet" />
            <MetricCard title="Produits ajoutés" value={kpis.productsPeriod} total={kpis.productsTotal} change={kpis.productsPeriod - kpis.productsPrevious} caption={`${formatCount(kpis.activeProducts)} actifs au total`} icon={Package} tone="teal" />
            <MetricCard title="Commandes créées" value={kpis.ordersPeriod} total={kpis.ordersTotal} change={kpis.ordersPeriod - kpis.ordersPrevious} caption="Commandes sur la période" icon={ShoppingCart} tone="amber" />
          </section>
          <section className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
            <Panel title="Flux d’activité" description="Nouveaux comptes, boutiques, produits, commandes et paiements réglés, jour par jour.">
              {snapshot.trend.some((day) => day.users + day.shops + day.products + day.orders + day.payments > 0)
                ? <AnalyticsCharts data={snapshot.trend} />
                : <div className="sa-empty-state"><Activity size={25} /><strong>Aucune activité sur cette période</strong><span>Choisissez une période plus large ou attendez les premières opérations réelles.</span></div>}
            </Panel>
            <Panel title="Encaissements confirmés" description="Paiements dont le statut est « réglé », ventilés par devise pour éviter tout mélange monétaire." accent="teal">
              <div className="mb-4 flex items-center gap-3 rounded-xl bg-[var(--sa-surface-strong)] p-3">
                <span className="sa-large-icon"><Wallet size={21} /></span>
                <div><p className="text-xs text-[var(--sa-muted)]">Transactions réglées</p><p className="text-2xl font-black tabular-nums text-[var(--sa-text)]">{formatCount(kpis.paidPaymentsPeriod)}</p></div>
              </div>
              {snapshot.paymentsByCurrency.length === 0 ? <p className="py-5 text-center text-xs text-[var(--sa-muted)]">Aucun paiement confirmé sur la période.</p> : (
                <div className="space-y-3">{snapshot.paymentsByCurrency.map((item) => <div key={item.currency} className="flex items-center justify-between gap-3 border-b border-[var(--sa-border)] pb-3 last:border-0"><div><p className="text-xs font-bold text-[var(--sa-text)]">{item.currency}</p><p className="text-[10px] text-[var(--sa-muted)]">{formatCount(item.count)} paiement(s)</p></div><strong className="text-sm tabular-nums text-[var(--sa-positive)]">{formatMoney(item.amount, item.currency)}</strong></div>)}</div>
              )}
            </Panel>
          </section>
          <section className="grid gap-4 md:grid-cols-3">
            <Panel title="Qualité de l’offre" description="Avis publiés et état de la réputation." accent="violet">
              <p className="text-3xl font-black text-[var(--sa-text)]">{kpis.averageRating === null ? "—" : kpis.averageRating.toLocaleString("fr-FR") + " / 5"}</p>
              <p className="mt-2 text-xs text-[var(--sa-muted)]">{formatCount(kpis.reviewsTotal)} avis enregistrés · moyenne calculée sur les avis publiés.</p>
            </Panel>
            <Panel title="Parrainage" description="Suivi des recommandations et récompenses.">
              <p className="text-3xl font-black text-[var(--sa-text)]">{formatCount(kpis.referralsRewarded)} <span className="text-sm font-semibold text-[var(--sa-muted)]">récompensés</span></p>
              <p className="mt-2 text-xs text-[var(--sa-muted)]">{formatCount(kpis.referralsTotal)} parrainages enregistrés au total.</p>
            </Panel>
            <Panel title="Mesure du trafic" description="Transparence sur les indicateurs non instrumentés." accent="amber">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--sa-warning)]"><Clock3 size={17} /> Non mesuré actuellement</div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--sa-muted)]">Les visites, recherches saisies, clics et conversions ne sont pas encore enregistrés comme événements analytiques. Aucun taux de conversion n’est donc affiché.</p>
            </Panel>
          </section>
        </>
      )}

      {activeTab === "growth" && (
        <section className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          <Panel title="Courbe de croissance" description="Évolution quotidienne des créations et transactions confirmées.">
            {snapshot.trend.some((day) => day.users + day.shops + day.products + day.orders + day.payments > 0)
              ? <AnalyticsCharts data={snapshot.trend} />
              : <div className="sa-empty-state"><Activity size={25} /><strong>Pas encore de série exploitable</strong><span>Les événements apparaîtront dès que la plateforme enregistrera de l’activité.</span></div>}
          </Panel>
          <Panel title="Comparaison avec la période précédente" description="Écart en volume entre la période sélectionnée et la période précédente.">
            {[
              ["Utilisateurs", kpis.usersPeriod, kpis.usersPrevious],
              ["Boutiques", kpis.shopsPeriod, kpis.shopsPrevious],
              ["Produits", kpis.productsPeriod, kpis.productsPrevious],
              ["Commandes", kpis.ordersPeriod, kpis.ordersPrevious],
              ["Paiements réglés", kpis.paidPaymentsPeriod, kpis.paidPaymentsPrevious],
            ].map(([label, current, previous]) => {
              const delta = Number(current) - Number(previous);
              return <div key={String(label)} className="flex items-center justify-between gap-3 border-b border-[var(--sa-border)] py-3 last:border-0"><div><p className="text-xs font-semibold text-[var(--sa-text)]">{label}</p><p className="text-[10px] text-[var(--sa-muted)]">Période précédente : {formatCount(Number(previous))}</p></div><span className={`sa-change ${delta >= 0 ? "sa-change-up" : "sa-change-down"}`}>{delta >= 0 ? "+" : "−"}{formatCount(Math.abs(delta))}</span></div>;
            })}
          </Panel>
        </section>
      )}

      {activeTab === "catalog" && (
        <section className="grid gap-4 xl:grid-cols-2">
          <Panel title="Performance par catégorie" description="Nombre de produits référencés et produits actifs.">
            {filtered.categories.length === 0 ? <div className="sa-empty-state"><Boxes size={24} /><strong>Aucune catégorie correspondante</strong></div> : <div className="space-y-3">{filtered.categories.map((item) => <div key={item.name} className="rounded-xl border border-[var(--sa-border)] p-3"><div className="flex justify-between gap-3"><strong className="text-sm text-[var(--sa-text)]">{item.name}</strong><span className="text-xs font-bold text-[var(--sa-accent)]">{formatCount(item.total)} produits</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--sa-track)]"><div className="h-full rounded-full bg-[var(--sa-teal)]" style={{ width: `${item.total ? item.active / item.total * 100 : 0}%` }} /></div><p className="mt-1 text-[10px] text-[var(--sa-muted)]">{formatCount(item.active)} actifs · {formatCount(item.total - item.active)} autres statuts</p></div>)}</div>}
          </Panel>
          <Panel title="Boutiques et catalogue" description="Boutiques classées par taille de catalogue ; articles vendus comptés sur la période." accent="violet">
            {filtered.shops.length === 0 ? <div className="sa-empty-state"><Store size={24} /><strong>Aucune boutique correspondante</strong></div> : <div className="overflow-x-auto"><table className="sa-table"><thead><tr><th>Boutique</th><th>État</th><th>Produits</th><th>Articles commandés</th></tr></thead><tbody>{filtered.shops.map((shop) => <tr key={shop.id}><td><strong>{shop.name}</strong><small>{[shop.city, shop.country].filter(Boolean).join(" · ") || "Localisation non renseignée"}</small></td><td><span className={`sa-status sa-status-${shop.status}`}>{statusLabel(shop.status)}</span></td><td>{formatCount(shop.products)}</td><td>{formatCount(shop.orderItems)}</td></tr>)}</tbody></table></div>}
          </Panel>
          <Panel title="Produits récents" description="Derniers produits enregistrés, avec leur catégorie, leur boutique, leur statut et le stock déclaré." accent="teal" className="xl:col-span-2">
            {filtered.products.length === 0 ? <div className="sa-empty-state"><Package size={24} /><strong>Aucun produit correspondant</strong></div> : <div className="overflow-x-auto"><table className="sa-table"><thead><tr><th>Produit</th><th>Boutique / catégorie</th><th>Statut</th><th>Prix</th><th>Stock déclaré</th></tr></thead><tbody>{filtered.products.map((product) => <tr key={product.id}><td><strong>{product.name}</strong></td><td><strong>{product.shop}</strong><small>{product.category}</small></td><td><span className={"sa-status sa-status-" + product.status}>{statusLabel(product.status)}</span></td><td>{formatMoney(product.price, product.currency)}</td><td>{product.stock === null ? "Non renseigné" : formatCount(product.stock)}</td></tr>)}</tbody></table></div>}
          </Panel>
        </section>
      )}

      {activeTab === "operations" && (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-surface)] p-4"><div className="flex items-center gap-2 text-[var(--sa-warning)]"><ShieldAlert size={17} /><h3 className="text-xs font-bold text-[var(--sa-text)]">Sécurité des comptes</h3></div><p className="mt-4 text-3xl font-black tabular-nums text-[var(--sa-text)]">{formatCount(kpis.suspendedUsers)}</p><p className="mt-1 text-[11px] text-[var(--sa-muted)]">Profils actuellement suspendus</p></div>
            <StatusList title="État actuel des boutiques" items={snapshot.statuses.shops} />
            <StatusList title="État actuel des produits" items={snapshot.statuses.products} />
            <StatusList title="État actuel des commandes" items={snapshot.statuses.orders} />
            <StatusList title="État actuel des paiements" items={snapshot.statuses.payments} />
            <StatusList title="État actuel des livraisons" items={snapshot.statuses.deliveries} />
            <StatusList title="État actuel des litiges" items={snapshot.statuses.disputes} />
            <StatusList title="État actuel du support" items={snapshot.statuses.support} />
          </section>
          <Panel title="Journal d’activité administrative" description="Dernières actions enregistrées pendant la période. Les identités personnelles et données sensibles sont volontairement exclues." accent="amber">
            {snapshot.activity.length === 0 ? <div className="sa-empty-state"><ShieldAlert size={24} /><strong>Aucune action journalisée sur cette période</strong></div> : <div className="space-y-3">{snapshot.activity.map((item, index) => <div key={`${item.createdAt}-${index}`} className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sa-border)] pb-3 last:border-0"><div><p className="text-sm font-semibold text-[var(--sa-text)]">{statusLabel(item.action)}</p><p className="mt-1 text-[10px] text-[var(--sa-muted)]">{item.entity} · {item.action}</p></div><time className="text-[10px] text-[var(--sa-muted)]">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.createdAt))}</time></div>)}</div>}
          </Panel>
        </>
      )}

      {activeTab === "methodology" && (
        <section className="grid gap-4 xl:grid-cols-2">
          <Panel title="Définition des indicateurs" description="Comment interpréter chaque chiffre présenté dans cette console." accent="blue">
            <dl className="space-y-3 text-xs">
              {[
                ["Utilisateurs", "Nombre de profils créés pendant la période ; le total enregistré est affiché séparément."],
                ["Boutiques et produits", "Créations sur la période ; les compteurs actifs correspondent au statut actuel « actif »."],
                ["Commandes", "Commandes créées pendant la période, quel que soit leur statut final."],
                ["Paiements réglés", "Paiements au statut « paid » dont paid_at se situe dans la période sélectionnée."],
                ["Montants par devise", "Sommes des paiements réglés, ventilées par devise. Aucun taux de change ni frais n'est appliqué."],
                ["Flux quotidien", "Nombre de créations par jour ; les paiements sont comptés à leur date de règlement."],
                ["Géographie", "Pays et villes issus des profils et boutiques créés dans la période, sans adresse personnelle."],
                ["États opérationnels", "Répartition actuelle des statuts ; ces compteurs ne sont pas limités à la période."],
                ["Catégories et boutiques", "Catégories et tailles de catalogue cumulées ; les articles commandés par boutique sont comptés sur la période."],
                ["Produits récents", "Les 12 derniers produits enregistrés, avec prix, statut et stock déclaré lorsqu'il existe."],
              ].map(([label, description]) => <div key={label} className="border-b border-[var(--sa-border)] pb-3 last:border-0"><dt className="font-bold text-[var(--sa-text)]">{label}</dt><dd className="mt-1 leading-relaxed text-[var(--sa-muted)]">{description}</dd></div>)}
            </dl>
          </Panel>
          <Panel title="Limites et prochaines mesures" description="Ce que la plateforme ne mesure pas encore et ce qu'il faudra instrumenter avant de l'afficher." accent="amber">
            <div className="space-y-3">
              {[
                ["Trafic", "Visites, visiteurs uniques, sources d'acquisition et pages consultées."],
                ["Recherche", "Termes saisis, nombre de recherches, résultats sans correspondance et taux de clic sur résultat."],
                ["Conversion", "Entonnoir visite → fiche produit → panier → commande → paiement réglé."],
                ["Rétention", "Cohortes d'utilisateurs, réachat, fréquence et délai avant la deuxième commande."],
                ["Performance commerciale", "Panier moyen, ventes nettes, remboursements, commissions et marge par devise."],
                ["Logistique", "Délais réels de préparation et livraison, retards, échecs et coûts par zone."],
              ].map(([label, description]) => <div key={label} className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-surface-strong)] p-3"><p className="text-xs font-bold text-[var(--sa-warning)]">{label} · Non mesuré</p><p className="mt-1 text-xs leading-relaxed text-[var(--sa-muted)]">{description}</p></div>)}
              <p className="rounded-xl border border-[var(--sa-border)] p-3 text-[11px] leading-relaxed text-[var(--sa-muted)]">La recherche située en haut de cette page filtre les listes analytiques affichées. Elle ne collecte ni ne conserve les requêtes de recherche effectuées par les clients sur la marketplace.</p>
            </div>
          </Panel>
        </section>
      )}

      {activeTab === "geography" && (
        <section className="grid gap-4 xl:grid-cols-2">
          <Panel title="Activité par pays" description="Profils et boutiques créés dans la période sélectionnée.">
            {filtered.countries.length === 0 ? <div className="sa-empty-state"><Globe2 size={24} /><strong>Aucune donnée géographique correspondante</strong></div> : <div className="space-y-3">{filtered.countries.map((item) => {
              const name = new Intl.DisplayNames(["fr"], { type: "region" }).of(item.code) ?? item.code;
              const max = Math.max(1, ...filtered.countries.map((entry) => entry.total));
              return <div key={item.code}><div className="mb-1 flex justify-between gap-3 text-xs"><span className="font-semibold text-[var(--sa-text)]">{name} <small className="ml-1 text-[var(--sa-muted)]">{item.code}</small></span><strong className="tabular-nums text-[var(--sa-text)]">{formatCount(item.total)}</strong></div><div className="h-2 overflow-hidden rounded-full bg-[var(--sa-track)]"><div className="h-full rounded-full bg-[var(--sa-accent)]" style={{ width: `${item.total / max * 100}%` }} /></div><p className="mt-1 text-[10px] text-[var(--sa-muted)]">{formatCount(item.profiles)} profils · {formatCount(item.shops)} boutiques</p></div>;
            })}</div>}
          </Panel>
          <Panel title="Activité par ville" description="Regroupement des localisations déclarées, sans affichage d’adresses personnelles." accent="teal">
            {filtered.cities.length === 0 ? <div className="sa-empty-state"><Building2 size={24} /><strong>Aucune ville correspondante</strong></div> : <div className="overflow-x-auto"><table className="sa-table"><thead><tr><th>Ville</th><th>Profils</th><th>Boutiques</th><th>Total</th></tr></thead><tbody>{filtered.cities.map((item) => <tr key={item.city}><td><strong>{item.city}</strong></td><td>{formatCount(item.profiles)}</td><td>{formatCount(item.shops)}</td><td>{formatCount(item.total)}</td></tr>)}</tbody></table></div>}
          </Panel>
        </section>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sa-border)] pt-3 text-[10px] text-[var(--sa-muted)]">
        <span>Source : données agrégées Supabase · autorisation vérifiée côté serveur.</span>
        <span>Limite de période : 366 jours · Aucun chiffre de démonstration.</span>
      </footer>
    </div>
  );
}
