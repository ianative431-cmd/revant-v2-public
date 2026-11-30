"use client";

import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Point = { day: string; users: number; shops: number; products: number; orders: number; payments: number };

function displayDate(value: string) {
  return new Date(`${value}T00:00:00Z`);
}

export default function AnalyticsCharts({ data }: { data: Point[] }) {
  const compact = useMemo(() => {
    if (data.length <= 60) return data;
    const monthly = data.length > 180;
    const buckets = new Map<string, Point>();

    for (const point of data) {
      const date = displayDate(point.day);
      let key: string;
      if (monthly) {
        key = `${point.day.slice(0, 7)}-01`;
      } else {
        const weekdayOffset = (date.getUTCDay() + 6) % 7;
        date.setUTCDate(date.getUTCDate() - weekdayOffset);
        key = date.toISOString().slice(0, 10);
      }
      const bucket = buckets.get(key) ?? { day: key, users: 0, shops: 0, products: 0, orders: 0, payments: 0 };
      bucket.users += point.users;
      bucket.shops += point.shops;
      bucket.products += point.products;
      bucket.orders += point.orders;
      bucket.payments += point.payments;
      buckets.set(key, bucket);
    }
    return Array.from(buckets.values());
  }, [data]);

  const monthly = data.length > 180;
  const interval = Math.max(0, Math.ceil(compact.length / 9) - 1);
  const label = (value: string) => new Intl.DateTimeFormat("fr-FR", monthly
    ? { month: "short", year: "2-digit" }
    : { day: "2-digit", month: "short" }).format(displayDate(value));

  return (
    <div className="h-72 w-full" role="img" aria-label="Évolution de l'activité, agrégée par semaine ou par mois selon la période">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={compact} margin={{ top: 8, right: 8, left: -18, bottom: 2 }} barGap={2}>
          <CartesianGrid stroke="var(--sa-chart-grid)" vertical={false} />
          <XAxis dataKey="day" interval={interval} tick={{ fill: "var(--sa-muted)", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={label} />
          <YAxis allowDecimals={false} width={38} tick={{ fill: "var(--sa-muted)", fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip labelFormatter={(value) => label(String(value ?? ""))} contentStyle={{ background: "var(--sa-tooltip-bg)", border: "1px solid var(--sa-border)", borderRadius: 12, color: "var(--sa-text)", fontSize: 11 }} />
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
