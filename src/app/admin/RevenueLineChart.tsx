"use client";

import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type RevenuePoint = { label: string; amount: number };

export default function RevenueLineChart({ data }: { data: RevenuePoint[] }) {
  return (
    <div className="h-56" role="img" aria-label="Courbe des revenus confirmés en XOF sur les 30 derniers jours">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--revant-admin-chart-muted)", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            minTickGap={20}
          />
          <YAxis hide />
          <Tooltip
            formatter={(value) => `${Number(value).toLocaleString("fr-FR")} XOF`}
            contentStyle={{
              background: "var(--revant-admin-tooltip-bg)",
              border: "1px solid var(--revant-admin-tooltip-border)",
              borderRadius: 12,
              color: "var(--revant-admin-tooltip-text)",
              fontSize: 12,
            }}
          />
          <Line
            type="monotone"
            dataKey="amount"
            stroke="var(--revant-admin-chart-accent)"
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 4, fill: "var(--revant-admin-chart-accent)" }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
