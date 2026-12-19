import { measureQuery } from "@/server/admin/query-timing";
import Workspace from "./Workspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUserRole, requireAdmin, requirePermission } from "@/server/auth/roles";
import AnalyticsDashboard, { type AnalyticsSnapshot } from "./AnalyticsDashboard";
export const dynamic = "force-dynamic";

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

export default async function AdminAnalyticsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const role = await getCurrentUserRole();
  const params = await searchParams;
  const now = new Date();
  const requestedRange = params.range ?? "30d";
  const range = ["7d", "30d", "90d", "365d", "custom"].includes(requestedRange) ? requestedRange : "30d";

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

  if (role !== "super_admin") return <Workspace from={from} to={to} range={range} />;
  await requirePermission("users.view");
  const supabase = await createSupabaseServerClient();
  const {
    result: { data, error },
    duration,
  } = await measureQuery(
    supabase.rpc("admin_analytics_snapshot", {
      p_from: from.toISOString(),
      p_to: to.toISOString(),
    }),
  );

  if (error || !data) {
    throw new Error(`Impossible de charger l’analytique sécurisée : ${error?.message ?? "réponse vide"}`);
  }

  return (
    <AnalyticsDashboard
      snapshot={data as AnalyticsSnapshot}
      duration={duration}
      range={range}
      fromDate={dateInput(from)}
      toDate={dateInput(new Date(to.getTime() - 1))}
    />
  );
}
