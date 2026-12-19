import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCurrentUserRole, requirePayoutReadPermission } from "@/server/auth/roles";
import Dashboard from "./Dashboard";
import "./withdrawals.css";

export const dynamic = "force-dynamic";

function mask(value: string | null) {
  if (!value) return null;
  return "••••" + value.slice(-4);
}

export default async function AdminRetraitsPage() {
  const user = await requirePayoutReadPermission();
  const owner = (await getCurrentUserRole()) === "super_admin";
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("payouts")
    .select(
      "id, seller_id, amount, currency, status, provider, destination_type, destination_reference, requested_at, approved_at, paid_at, failure_reason",
    )
    .order("requested_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Impossible de charger les retraits.");
  const rows = (data ?? []).map(({ destination_reference, ...item }) => ({
    ...item,
    reference: mask(destination_reference),
  }));
  return <Dashboard rows={rows} owner={owner ? user.id : null} now={new Date().getTime()} />;
}
