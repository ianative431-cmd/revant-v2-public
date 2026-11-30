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
            tick={{ fill: "var(--brand-muted)", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            minTickGap={20}
          />
          <YAxis hide />
          <Tooltip
            formatter={(value) => `${Number(value).toLocaleString("fr-FR")} XOF`}
            contentStyle={{
              background: "#131B27",
              border: "1px solid #2A394B",
              borderRadius: 12,
              color: "#E7EDF5",
              fontSize: 12,
            }}
          />
          <Line
            type="monotone"
            dataKey="amount"
            stroke="#65B8FF"
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 4, fill: "#65B8FF" }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
