export const METRICS = [
  { id: "orders", label: "Commandes", key: "support.manage" },
  { id: "payments", label: "Paiements réglés", key: "finance.view" },
  { id: "products", label: "Nouveaux produits", key: "products.view" },
  { id: "shops", label: "Nouvelles boutiques", key: "shops.view" },
  { id: "users", label: "Inscriptions", key: "users.view" },
] as const;
export type Metric = (typeof METRICS)[number]["id"];
export type Counts = Partial<Record<Metric, number>>;
export type Point = Counts & { day: string };
export function daysInRange(start: Date, end: Date, days: Record<string, Counts>) {
  const points: Point[] = [];
  for (let d = start.getTime(); d < end.getTime(); d += 86400000) {
    const day = new Date(d).toISOString().slice(0, 10);
    points.push({ day, ...days[day] });
  }
  return points;
}
export function series(data: Point[], id: Metric) {
  const size = data.length > 180 ? 1 : data.length > 60 ? 7 : 1;
  const items: { start: string; end: string; value: number }[] = [];
  for (const point of data) {
    const last = items.at(-1);
    const next =
      data.length > 180
        ? last?.start.slice(0, 7) !== point.day.slice(0, 7)
        : !last || Date.parse(point.day) - Date.parse(last.start) >= size * 86400000;
    if (!last || next) items.push({ start: point.day, end: point.day, value: point[id] ?? 0 });
    else {
      last.end = point.day;
      last.value += point[id] ?? 0;
    }
  }
  return items;
}
export function change(current: number, previous?: number) {
  if (!previous) return current ? "Nouveau" : "Stable";
  const n = ((current - previous) * 100) / previous;
  return n === 0
    ? "Stable"
    : new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1, signDisplay: "always" }).format(n) + " %";
}
