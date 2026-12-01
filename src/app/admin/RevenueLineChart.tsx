"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type RevenuePoint = { label: string; amount: number };

export default function RevenueLineChart({ data }: { data: RevenuePoint[] }) {
  return (
    <div className="sa-revenue-chart" role="img" aria-label="Courbe violette des revenus confirmés en XOF sur les 30 derniers jours">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 14, right: 12, left: -18, bottom: 0 }}>
          <defs><linearGradient id="revantRevenueFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7956D8" stopOpacity={0.24}/><stop offset="95%" stopColor="#7956D8" stopOpacity={0.015}/></linearGradient></defs>
          <CartesianGrid vertical={false} stroke="var(--sa-chart-grid)" strokeDasharray="4 5"/>
          <XAxis dataKey="label" tick={{ fill: "var(--sa-chart-muted)", fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={20} tickMargin={10}/>
          <YAxis hide/>
          <Tooltip formatter={(value) => [`${Number(value).toLocaleString("fr-FR")} XOF`, "Revenus"]} contentStyle={{ background: "var(--sa-tooltip-bg)", border: "1px solid var(--sa-border)", borderRadius: 12, color: "var(--sa-text)", fontSize: 12, boxShadow: "0 10px 30px rgba(22,16,40,.12)" }}/>
          <Area type="monotone" dataKey="amount" stroke="#7956D8" strokeWidth={3} fill="url(#revantRevenueFill)" activeDot={{ r: 5, fill: "#7956D8", stroke: "#FFFFFF", strokeWidth: 2 }} dot={false}/>
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
