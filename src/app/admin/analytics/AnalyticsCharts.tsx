"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Point = { day: string; users: number; shops: number; products: number; orders: number; payments: number };

export default function AnalyticsCharts({ data }: { data: Point[] }) {
  const interval = Math.max(0, Math.ceil(data.length / 9) - 1);
  return (
    <div className="h-72 w-full" role="img" aria-label="Évolution quotidienne des utilisateurs, boutiques, produits, commandes et paiements réglés">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 2 }} barGap={2}>
          <CartesianGrid stroke="var(--sa-chart-grid)" vertical={false} />
          <XAxis dataKey="day" interval={interval} tick={{ fill: "var(--sa-muted)", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(value) => new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short" }).format(new Date(`${value}T00:00:00`))} />
          <YAxis allowDecimals={false} width={38} tick={{ fill: "var(--sa-muted)", fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip labelFormatter={(value) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(`${value}T00:00:00`))} contentStyle={{ background: "var(--sa-tooltip-bg)", border: "1px solid var(--sa-border)", borderRadius: 12, color: "var(--sa-text)", fontSize: 11 }} />
          <Legend wrapperStyle={{ fontSize: 10, color: "var(--sa-muted)" }} />
          <Bar dataKey="users" name="Utilisateurs" fill="var(--sa-series-users)" radius={[3, 3, 0, 0]} />
          <Bar dataKey="shops" name="Boutiques" fill="var(--sa-series-shops)" radius={[3, 3, 0, 0]} />
          <Bar dataKey="products" name="Produits" fill="var(--sa-series-products)" radius={[3, 3, 0, 0]} />
          <Bar dataKey="orders" name="Commandes" fill="var(--sa-series-orders)" radius={[3, 3, 0, 0]} />
          <Bar dataKey="payments" name="Paiements réglés" fill="var(--sa-series-payments)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
