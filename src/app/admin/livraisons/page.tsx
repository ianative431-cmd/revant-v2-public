import { getAdminDeliveryOperations } from "@/server/admin/delivery-operations";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/server/auth/roles";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import "../operations.css";
import Refresh from "@/app/compte/livraisons/Refresh";
import Fleet from "./Fleet";

async function dispatch(form: FormData) {
  "use server";
  await requirePermission("support.manage");
  const { data, error } = await createSupabaseAdminClient().rpc("dispatch_delivery", {
    mission: String(form.get("mission")),
    courier: String(form.get("courier")),
  });
  revalidatePath("/admin/livraisons");
  revalidatePath("/compte/livraisons");
  redirect("/admin/livraisons?result=" + (!error && data ? "ok" : "error"));
}
export default async function Deliveries({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { result } = await searchParams;
  const { deliveries, drivers, companies, orders } = await getAdminDeliveryOperations();
  const active = await createSupabaseAdminClient()
    .from("drivers")
    .select("id,full_name,vehicle_type,company_id")
    .eq("status", "active")
    .not("user_id", "is", null)
    .order("full_name");
  const rows = deliveries.map((d) => {
    const order = orders.find((o) => o.id === d.order_id),
      driver = drivers.find((t) => t.id === d.driver_id);
    return {
      id: d.id,
      number: order?.order_number || d.order_id.slice(0, 8),
      status: d.status,
      company: companies.find((c) => c.id === d.company_id)?.name,
      companyId: d.company_id,
      driver: driver?.full_name,
      vehicle: driver?.vehicle_type,
      driverId: d.driver_id,
      ready: !!d.requested_at && !d.driver_id && d.status === "unassigned" && order?.status === "confirmed",
      dates: [d.requested_at, d.assigned_at, d.picked_up_at, d.delivered_at],
    };
  });
  return (
    <main className="op-center">
      <header>
        <small>OPÉRATIONS · 100 DERNIÈRES MISSIONS</small>
        <h1>Livraisons</h1>
        <div>
          {active.error
            ? "Liste des livreurs indisponible"
            : active.data.length === 1
              ? "1 livreur actif"
              : active.data.length + " livreurs actifs"}{" "}
          · {rows.filter((d) => d.ready).length} à attribuer
        </div>
        <Refresh />
      </header>
      {result && (
        <p role="status">
          {result === "ok"
            ? "Mission attribuée et notifications enregistrées."
            : "Attribution refusée. Vérifie la disponibilité de la mission et du livreur."}
        </p>
      )}
      <Fleet rows={rows} active={active.data ?? []} dispatch={dispatch} />
    </main>
  );
}
