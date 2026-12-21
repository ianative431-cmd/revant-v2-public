import { studioDb } from "@/server/studio/db";
import type { AvailableDelivery, AssignedDelivery } from "./Board";
import Scene from "@/components/account/Scene";
import AccountHeader from "@/components/account/AccountHeader";
import { Bike, Store, ShoppingBag } from "lucide-react";
import BottomNav from "@/components/layout/BottomNav";
import Orders from "./Orders";
import Refresh from "./Refresh";
import Board, { Problem } from "./Board";
import Link from "next/link";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseServerClient } from "@/lib/supabase/server";
type DriverDashboardRpc = {
  rpc: (name: string) => Promise<{ data: unknown; error: { message: string } | null }>;
};

const tabs = [
  ["achats", "Mes achats", ShoppingBag],
  ["boutique", "Boutique", Store],
  ["livreur", "Livreur", Bike],
] as const;
export default async function DeliveriesPage({
  searchParams,
}: {
  searchParams: Promise<{ vue?: string; etat?: string }>;
}) {
  const { vue, etat } = await searchParams;
  const user = await requireUserWithLegalConsent();
  const mode = vue === "achats" || vue === "boutique" ? vue : "livreur";
  return (
    <div className="min-h-screen bg-brand-bg text-brand-text">
      <main className="desk narrow">
        <AccountHeader title="Livraisons">
          <Refresh />
        </AccountHeader>
        <nav aria-label="Espaces de livraison" className="desk-tabs desk-roles">
          {tabs.map(([id, label, Icon]) => (
            <Link
              key={id}
              prefetch={false}
              href={"/compte/livraisons?vue=" + id}
              aria-current={mode === id ? "page" : undefined}
            >
              <Icon size={16} />
              {label}
            </Link>
          ))}
        </nav>
        {mode === "livreur" ? (
          <DriverDeliveries userId={user.id} />
        ) : (
          <Orders filter={etat} seller={mode === "boutique"} userId={user.id} />
        )}
      </main>
      <BottomNav />
    </div>
  );
}
async function DriverDeliveries({ userId }: { userId: string }) {
  const supabase = await createSupabaseServerClient();
  const { data: driver, error: driverError } = await supabase
    .from("drivers")
    .select("id,full_name,vehicle_type,status")
    .eq("user_id", userId)
    .maybeSingle();

  if (driverError) return <Problem />;
  if (!driver || driver.status !== "active")
    return (
      <section className="space-y-4">
        <div className="desk-banner">
          <div>
            <span className="desk-eyebrow">Espace livreur</span>
            <h2>Livrer avec Revant</h2>
          </div>
          <Scene />
        </div>
        <p className="text-sm leading-relaxed text-brand-muted">
          Seuls les livreurs validés par Revant peuvent accepter des missions. Contacte l’assistance pour
          demander l’activation de ton profil.
        </p>
        <Link className="desk-button solid" href="/compte/support/nouveau?demande=livreur">
          Demander l’activation
        </Link>
      </section>
    );

  const rpc = supabase as unknown as DriverDashboardRpc;
  const [availableResult, assignedResult] = await Promise.all([
    rpc.rpc("driver_list_available_deliveries"),
    rpc.rpc("driver_list_assigned_deliveries"),
  ]);
  const available = availableResult.error ? [] : ((availableResult.data as AvailableDelivery[] | null) ?? []);
  const assigned = assignedResult.error ? [] : ((assignedResult.data as AssignedDelivery[] | null) ?? []);

  // Only order IDs returned by this authenticated driver's assigned-missions RPC.
  const amounts = assigned.length
    ? await studioDb().from("delivery_terms").select("order_id,subtotal,fee").eq("state", "accepted")
        .in("order_id", assigned.map((delivery) => delivery.order_id))
    : null;
  const totals = new Map(amounts?.data?.map((d) => [d.order_id, d.subtotal + d.fee]));
  return (
    <Board
      driver={driver}
      assigned={assigned.map((d) => ({...d, agreedTotal: totals.get(d.order_id)}))}
      available={available}
      assignedError={!!assignedResult.error}
      availableError={!!availableResult.error}
    />
  );
}
