"use client";

import { useId, useState } from "react";

type RevenuePoint = { label: string; amount: number };
const amount = (n: number) => n.toLocaleString("fr-FR") + " XOF";
export default function RevenueLineChart({ data }: { data: RevenuePoint[] }) {
  const [index, select] = useState<number | null>(null);
  const id = useId();
  if (!data.length) return null;
  const max = Math.max(1, ...data.map((d) => d.amount));
  const last = data.length - 1;
  const active = Math.min(last, index ?? last);
  const points = data.map((d, i) => ({ x: last ? (i * 600) / last : 300, y: 145 - (135 * d.amount) / max }));
  const path = points.map(({ x, y }, i) => (i ? "L" + x + " " + y : "M" + x + " " + y)).join(" ");
  const cursor = points[active];
  return (
    <div className="rv-revenue">
      <div>
        <strong>{amount(data[active].amount)}</strong>
        <span>{data[active].label}</span>
      </div>
      <div className="rv-line">
        <svg viewBox="0 0 600 150" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="var(--studio-color)" stopOpacity=".46" />
              <stop offset="1" stopColor="var(--studio-color)" stopOpacity=".02" />
            </linearGradient>
          </defs>
          {[10, 55, 100, 145].map((y) => (
            <path key={y} d={"M0 " + y + "h600"} stroke="var(--sa-border)" strokeDasharray="4 5" />
          ))}
          {last > 0 && (
            <>
              <path fill={"url(#" + id + ")"} d={path + " L600 145 L0 145 Z"} />
              <path
                fill="none"
                d={path}
                stroke="var(--tone)"
                strokeLinejoin="round"
                strokeWidth="2.6"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
          <path d={"M" + cursor.x + " 0V145"} stroke="var(--tone)" opacity=".6" strokeDasharray="4 4" />
        </svg>
        <i style={{ left: cursor.x / 6 + "%", top: cursor.y / 1.5 + "%" }} />
        {last > 0 && (
          <input
            type="range"
            min="0"
            max={last}
            value={active}
            aria-label="Paiements réglés par jour"
            aria-valuetext={data[active].label + " · " + amount(data[active].amount)}
            onChange={(e) => select(Number(e.target.value))}
            onPointerMove={(e) => {
              if (e.pointerType !== "mouse" || e.buttons) return;
              const rect = e.currentTarget.getBoundingClientRect();
              select(Math.min(last, Math.max(0, Math.round((last * (e.clientX - rect.left)) / rect.width))));
            }}
          />
        )}
      </div>
      <footer>
        {data.map((d, i) =>
          i === 0 || i === last || (last >= 6 && i === Math.floor(last / 2)) ? (
            <span key={i}>{d.label}</span>
          ) : null,
        )}
      </footer>
    </div>
  );
}
