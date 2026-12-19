"use client";
import { useEffect, useId, useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  ChartNoAxesColumn,
  ChartSpline,
  Gauge,
  MousePointerClick,
  Server,
  Monitor,
  Users,
  Store,
  Boxes,
  Wallet,
  ShoppingBag,
} from "lucide-react";
import { METRICS, series, change, type Metric, type Point, type Counts } from "./series";
const icons = { users: Users, shops: Store, orders: ShoppingBag, payments: Wallet, products: Boxes };
const num = (x: number) => x.toLocaleString("fr-FR");
const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
function label(day: string) {
  return dateFormat.format(new Date(day + "T00:00:00Z"));
}
function columns(values: number[], height: number) {
  const max = height === 190 ? Math.max(4, Math.ceil(Math.max(...values) / 4) * 4) : Math.max(1, ...values);
  return values.map((v, i) => ({
    x: values.length === 1 ? 300 : (i * 600) / (values.length - 1),
    y: height - (v / max) * (height === 190 ? height : height - 6),
  }));
}
function path(points: { x: number; y: number }[]) {
  return points
    .map(({ x, y }, i) => {
      if (!i) return "M" + x + " " + y;
      const prev = points[i - 1];
      const mid = (x + prev.x) / 2;
      return "C" + mid + " " + prev.y + " " + mid + " " + y + " " + x + " " + y;
    })
    .join(" ");
}
export default function ActivityPanel({
  data,
  previous,
  metrics,
  duration,
  compact = false,
}: {
  data: Point[];
  previous: Counts;
  metrics: Metric[];
  duration: number;
  compact?: boolean;
}) {
  const [selected, select] = useState(metrics[0]);
  const [bars, setBars] = useState(false);
  const [focus, setFocus] = useState<number | null>(null);
  const fill = useId();
  const groups = useMemo(
    () =>
      METRICS.filter((m) => metrics.includes(m.id)).map((m) => {
        const points = series(data, m.id),
          total = points.reduce((n, p) => n + p.value, 0);
        return { ...m, total, points, prior: previous[m.id] ?? 0 };
      }),
    [data, previous, metrics],
  );
  const active = groups.find((m) => m.id === selected) ?? groups[0];
  if (!active || !data.length) return null;
  const { points } = active;
  const values = points.map((p) => p.value);
  const peak = Math.max(...values);
  const dayPeak = data.reduce((a, b) => ((b[active.id] ?? 0) > (a[active.id] ?? 0) ? b : a));
  const coords = columns(values, 190);
  const d = path(coords);
  const index = Math.min(focus ?? values.indexOf(peak), points.length - 1);
  const point = points[index],
    coord = coords[index];
  const portion =
    point.start === point.end ? label(point.start) : label(point.start) + " – " + label(point.end);
  const each = points.length === 1 ? 0 : 600 / (points.length - 1);
  const marks = [...new Set([0, 1, 2, 3].map((i) => Math.round((i * (points.length - 1)) / 3)))];
  return (
    <div className="rv-analysis">
      <div className="rv-metrics" aria-label="Indicateur du graphique">
        {groups.map(({ id, label, total, prior, points }) => {
          const Icon = icons[id];
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active.id === id}
              onClick={() => {
                select(id);
                setFocus(null);
              }}
            >
              <span>
                <Icon size={16} />
                {label}
              </span>
              <strong>{num(total)}</strong>
              <small data-delta={Math.sign(total - prior)}>{change(total, prior)}</small>
              <svg viewBox="0 0 600 42" preserveAspectRatio="none" aria-hidden="true">
                <path
                  d={path(
                    columns(
                      points.map((p) => p.value),
                      42,
                    ),
                  )}
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={2}
                  stroke="currentColor"
                  fill="none"
                />
              </svg>
            </button>
          );
        })}
      </div>
      <div className="rv-split">
        <section className="rv-card rv-graph">
          <div className="rv-row">
            <div>
              <small>{data.length > 180 ? "PAR MOIS" : data.length > 60 ? "PAR SEMAINE" : "PAR JOUR"}</small>
              <h2>{active.label}</h2>
            </div>
            <div className="rv-modes">
              {[ChartSpline, ChartNoAxesColumn].map((Icon, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={i ? "Barres" : "Courbe"}
                  aria-pressed={bars === !!i}
                  onClick={() => setBars(!!i)}
                >
                  <Icon size={18} />
                </button>
              ))}
            </div>
          </div>
          <div className="rv-legend">
            <span>
              <i />
              {num(active.total)} sur la période
            </span>
            <span>{num(active.prior)} précédemment</span>
          </div>
          <div
            className="rv-plot"
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              setFocus(
                Math.max(
                  0,
                  Math.min(
                    points.length - 1,
                    Math.round(((e.clientX - box.left) / box.width) * (points.length - 1)),
                  ),
                ),
              );
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setFocus(null);
            }}
          >
            <div className="rv-yaxis" aria-hidden="true">
              {[4, 3, 2, 1, 0].map((i) => (
                <span key={i}>
                  {new Intl.NumberFormat("fr-FR", { notation: "compact" }).format(
                    i * Math.max(1, Math.ceil(peak / 4)),
                  )}
                </span>
              ))}
            </div>
            <svg viewBox="0 0 600 190" preserveAspectRatio="none" aria-hidden="true" overflow="visible">
              <defs>
                <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".34" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0, 1, 2, 3, 4].map((n) => (
                <line
                  key={n}
                  x1="0"
                  x2="600"
                  y1={n * 47.5}
                  y2={n * 47.5}
                  stroke="var(--sa-border)"
                  strokeDasharray="4 5"
                />
              ))}
              {bars ? (
                coords.map(({ x, y }, i) => {
                  const width = Math.min(48, (each || 60) * 0.65);
                  return (
                    <rect
                      key={i}
                      x={x - width / 2}
                      y={y}
                      height={190 - y}
                      width={width}
                      rx={Math.min(5, width / 3)}
                      fill="currentColor"
                      opacity={i === index ? 1 : 0.58}
                    />
                  );
                })
              ) : (
                <>
                  <path d={points.length === 1 ? "" : d + " L600 190 L0 190 Z"} fill={"url(#" + fill + ")"} />
                  <path
                    d={d}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    vectorEffect="non-scaling-stroke"
                    strokeLinecap="round"
                  />
                </>
              )}
              <line
                x1={coord.x}
                x2={coord.x}
                y1={coord.y}
                y2={190}
                stroke="currentColor"
                strokeDasharray="3 4"
              />
            </svg>
            <span className="rv-knot" style={{ left: coord.x / 6 + "%", top: coord.y / 1.9 + "%" }} />
            <output
              style={{
                left: Math.max(0, Math.min(100, coord.x / 6)) + "%",
                transform: "translateX(-" + coord.x / 6 + "%)",
                bottom: (190 - coord.y) / 1.9 + "%",
              }}
            >
              {portion} · <b>{num(point.value)}</b>
            </output>
            <input
              type="range"
              aria-label={"Détail des données · " + active.label}
              aria-valuetext={portion + " · " + point.value}
              min="0"
              max={values.length - 1}
              value={index}
              onChange={(e) => setFocus(Number(e.target.value))}
            />
          </div>
          <div className="rv-axis">
            {marks.map((i) => (
              <span key={i}>{label(points[i].start)}</span>
            ))}
          </div>
          <div className="rv-foot">
            <span>
              <Activity size={15} />
              Moyenne par jour{" "}
              <b>{(active.total / data.length).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}</b>
            </span>
            <span>
              <ArrowUpRight size={15} />
              {peak ? "Pic le " + label(dayPeak.day) : "Aucune activité"}{" "}
              {peak > 0 && <b>{num(dayPeak[active.id] ?? 0)}</b>}
            </span>
          </div>
        </section>
        {compact ? (
          <section className="rv-card rv-compare">
            <small>ÉVOLUTION</small>
            <h2>Comparatif</h2>
            {groups.map((g) => (
              <div key={g.id}>
                <span>
                  {g.label}
                  <b>
                    {num(g.total)} / {num(g.prior)}
                  </b>
                </span>
                <meter value={g.total} max={Math.max(1, g.total, g.prior)} />
              </div>
            ))}
            <small>Période choisie / période précédente</small>
          </section>
        ) : (
          <DeviceSpeed duration={duration} />
        )}
      </div>
    </div>
  );
}
function DeviceSpeed({ duration }: { duration: number }) {
  const [stats, setStats] = useState<{ response?: number; paint?: number; tap?: number }>({});
  useEffect(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const first = performance.getEntriesByName("first-contentful-paint")[0];
    const update = () =>
      setStats((s) => ({
        ...s,
        response: nav?.responseStart,
        paint: first?.startTime ?? performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
      }));
    const t = setTimeout(update, 100);
    let frame = 0;
    const click = () => {
      const start = performance.now();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setStats((s) => ({ ...s, tap: performance.now() - start })));
    };
    document.addEventListener("click", click, true);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(frame);
      document.removeEventListener("click", click, true);
    };
  }, []);
  return (
    <section className="rv-card rv-speed">
      <div className="rv-row">
        <div>
          <small>SUR CET APPAREIL</small>
          <h2>Vitesse</h2>
        </div>
        <Gauge size={27} />
      </div>
      {[
        { title: "Requête des données", value: duration, Icon: Activity },
        { title: "Premier octet", value: stats.response, Icon: Server },
        { title: "Premier affichage", value: stats.paint, Icon: Monitor },
        { title: "Clic → image suivante", value: stats.tap, Icon: MousePointerClick },
      ].map(({ title, value, Icon }) => (
        <div className="rv-timing" key={title}>
          <Icon size={16} />
          <span>{title}</span>
          <b>{value == null ? "—" : num(Math.round(value)) + " ms"}</b>
        </div>
      ))}
      <p>
        Les temps d’ouverture concernent le dernier chargement complet de ce navigateur. Touche un indicateur
        pour mesurer le délai avant la prochaine image.
      </p>
    </section>
  );
}
