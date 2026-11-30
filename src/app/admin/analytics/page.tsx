import nextDynamic from "next/dynamic";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdminOverviewStats } from "@/server/admin/stats";
import { getCurrentUserRole, requirePermission } from "@/server/auth/roles";
import AnalyticsDashboard, { type AnalyticsSnapshot } from "./AnalyticsDashboard";

const LegacyAnalyticsDashboard = nextDynamic(() => import("./LegacyAnalyticsDashboard"), { ssr: true });

export const dynamic = "force-dynamic";

function countryName(code: string) {
  try { return new Intl.DisplayNames(["fr"], { type: "region" }).of(code) ?? code; }
  catch { return code; }
}

type SearchParams = {
  range?: string;
  from?: string;
  to?: string;
};

function validDate(value?: string): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? null : parsed;
}

function dateInput(value: Date) {
  return value.toISOString().slice(0, 10);
}

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("users.view");
  const role = await getCurrentUserRole();

  if (role !== "super_admin") {
    const db = createSupabaseAdminClient();
    const [stats, profileResult, shopResult] = await Promise.all([
      getAdminOverviewStats(),
      db.from("profiles").select("city,country_code,created_at,is_suspended").limit(10000),
      db.from("shops").select("city,country_code,created_at,status").limit(10000),
    ]);
    if (profileResult.error || shopResult.error) {
      throw new Error("Impossible de charger les données analytiques géographiques.");
    }
    const profiles = profileResult.data ?? [];
    const shops = shopResult.data ?? [];
    const geographyMap = new Map<string, { profiles: number; shops: number }>();
    for (const row of profiles) {
      const code = (row.country_code || "").trim().toUpperCase();
      if (!code) continue;
      const item = geographyMap.get(code) ?? { profiles: 0, shops: 0 };
      item.profiles += 1;
      geographyMap.set(code, item);
    }
    for (const row of shops) {
      const code = (row.country_code || "").trim().toUpperCase();
      if (!code) continue;
      const item = geographyMap.get(code) ?? { profiles: 0, shops: 0 };
      item.shops += 1;
      geographyMap.set(code, item);
    }
    const geography = Array.from(geographyMap.entries())
      .map(([code, item]) => ({ code, name: countryName(code), ...item, total: item.profiles + item.shops }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 12);
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() - (5 - index));
      return { key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`, label: date.toLocaleDateString("fr-FR", { month: "short" }), profiles: 0, shops: 0 };
    });
    const monthIndex = new Map(months.map((month, index) => [month.key, index]));
    for (const row of profiles) {
      const index = monthIndex.get(row.created_at.slice(0, 7));
      if (index !== undefined) months[index].profiles += 1;
    }
    for (const row of shops) {
      const index = monthIndex.get(row.created_at.slice(0, 7));
      if (index !== undefined) months[index].shops += 1;
    }
    return <LegacyAnalyticsDashboard
      totals={{ users: stats.users, shops: stats.shops, products: stats.products, orders: stats.orders }}
      geography={geography}
      trend={months}
      sampledProfiles={profiles.length}
      sampledShops={shops.length}
    />;
  }

  const params = await searchParams;
  const now = new Date();
  const requestedRange = params.range ?? "30d";
  const range = ["7d", "30d", "90d", "365d", "custom"].includes(requestedRange)
    ? requestedRange
    : "30d";

  let from: Date;
  let to: Date;

  if (range === "custom") {
    const customFrom = validDate(params.from);
    const customTo = validDate(params.to);
    if (customFrom && customTo && customTo >= customFrom) {
      from = customFrom;
      to = new Date(customTo);
      to.setUTCDate(to.getUTCDate() + 1);
      if (to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) {
        from = new Date(to);
        from.setUTCDate(from.getUTCDate() - 366);
      }
    } else {
      from = new Date(now);
      from.setUTCDate(from.getUTCDate() - 29);
      from.setUTCHours(0, 0, 0, 0);
      to = now;
    }
  } else {
    const days = range === "7d" ? 7 : range === "90d" ? 90 : range === "365d" ? 365 : 30;
    from = new Date(now);
    from.setUTCDate(from.getUTCDate() - (days - 1));
    from.setUTCHours(0, 0, 0, 0);
    to = now;
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_analytics_snapshot", {
    p_from: from.toISOString(),
    p_to: to.toISOString(),
  });

  if (error || !data) {
    throw new Error(`Impossible de charger l’analytique sécurisée : ${error?.message ?? "réponse vide"}`);
  }

  return (
    <AnalyticsDashboard
      snapshot={data as AnalyticsSnapshot}
      range={range}
      fromDate={dateInput(from)}
      toDate={dateInput(new Date(to.getTime() - 1))}
    />
  );
}
