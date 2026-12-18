import Scene from "@/components/account/Scene";
import AccountHeader from "@/components/account/AccountHeader";
import { Bike, Store, ShoppingBag, MapPin, Package } from "lucide-react";
import BottomNav from "@/components/layout/BottomNav";
import Orders from "./Orders";
import Refresh from "./Refresh";
import Progress from "./Progress";
import Link from "next/link";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ClaimDeliveryButton,
  DeliveryCodeForm,
  DeliveryStepButton,
  DeliveryIncidentForm,
} from "./DriverActions";

type AvailableDelivery = {
  delivery_id: string;
  order_id: string;
  order_number: string;
  pickup_address: string | null;
  created_at: string;
  requested_at: string;
};

type AssignedDelivery = {
  delivery_id: string;
  order_id: string;
  order_number: string;
  status: "assigned" | "picked_up" | "in_transit" | "failed";
  pickup_address: string | null;
  delivery_address: string | null;
  delivery_code_hint: string | null;
  assigned_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  failure_reason: string | null;
  created_at: string;
};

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
function Problem() {
  return (
    <p role="alert" className="rounded-xl border border-brand-border bg-brand-surface p-4 text-sm">
      Impossible de charger ces livraisons. Actualise la page ou{" "}
      <Link className="underline" href="/compte/support">
        contacte l’assistance
      </Link>
      .
    </p>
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

  return (
    <div className="space-y-5 [overflow-wrap:anywhere]">
      <div className="desk-banner">
        <div>
          <span className="desk-eyebrow">{driver.full_name}</span>
          <h2>Mes missions</h2>
          <p className="text-xs">Les destinations sont visibles après attribution.</p>
        </div>
        <Scene />
      </div>
      <section className="revant-driver-section rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Mes livraisons attribuées</h2>
          <span className="text-xs text-brand-muted">{assignedResult.error ? "—" : assigned.length}</span>
        </div>
        {assignedResult.error ? (
          <Problem />
        ) : assigned.length === 0 ? (
          <p className="mt-3 text-sm text-brand-muted">Aucune livraison ne t’est actuellement attribuée.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {assigned.map((delivery) => (
              <article
                key={delivery.delivery_id}
                className="revant-driver-mission rounded-xl border border-[var(--brand-border)] p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">Commande {delivery.order_number}</p>
                    <p className="mt-1 text-xs text-brand-muted">
                      Attribuée le{" "}
                      {delivery.assigned_at ? new Date(delivery.assigned_at).toLocaleString("fr-FR") : "—"}
                    </p>
                  </div>
                </div>
                <div className="mt-3">
                  <Progress status="confirmed" delivery={delivery} />
                </div>
                {delivery.pickup_address && (
                  <p className="mt-3 text-sm">
                    <span className="font-semibold">
                      <Package className="inline mr-2" size={16} />
                      Retrait :{" "}
                    </span>
                    {delivery.pickup_address}
                  </p>
                )}
                {delivery.delivery_address && (
                  <p className="mt-2 text-sm">
                    <span className="font-semibold">
                      <MapPin className="inline mr-2" size={16} />
                      Destination :{" "}
                    </span>
                    {delivery.delivery_address}
                  </p>
                )}
                {delivery.delivery_code_hint && delivery.status === "in_transit" && (
                  <p className="mt-2 text-xs text-brand-muted">
                    Le code de remise se termine par {delivery.delivery_code_hint}.
                  </p>
                )}
                <div className="mt-3">
                  {delivery.status === "assigned" && (
                    <DeliveryStepButton deliveryId={delivery.delivery_id} status="picked_up" />
                  )}
                  {delivery.status === "picked_up" && (
                    <DeliveryStepButton deliveryId={delivery.delivery_id} status="in_transit" />
                  )}
                  {delivery.status === "in_transit" && <DeliveryCodeForm deliveryId={delivery.delivery_id} />}
                  {delivery.status !== "failed" && <DeliveryIncidentForm deliveryId={delivery.delivery_id} />}
                  {delivery.status === "failed" && (
                    <p className="text-xs text-brand-text">
                      {delivery.failure_reason || "Incident signalé."}{" "}
                      <Link className="underline" href="/compte/support">
                        Contacter l’assistance
                      </Link>
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="revant-driver-section rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Livraisons disponibles</h2>
          <span className="text-xs text-brand-muted">{availableResult.error ? "—" : available.length}</span>
        </div>
        {availableResult.error ? (
          <Problem />
        ) : available.length === 0 ? (
          <p className="mt-3 text-sm text-brand-muted">
            Aucune nouvelle livraison disponible pour le moment.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {available.map((delivery) => (
              <article
                key={delivery.delivery_id}
                className="revant-driver-available-mission flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--brand-border)] p-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold">Commande {delivery.order_number}</p>
                  <p className="mt-1 text-sm text-brand-muted">
                    {delivery.pickup_address || "Point de retrait à confirmer"}
                  </p>
                  <p className="mt-1 text-xs text-brand-muted">
                    Demande du {new Date(delivery.requested_at).toLocaleString("fr-FR")}
                  </p>
                </div>
                <ClaimDeliveryButton deliveryId={delivery.delivery_id} />
              </article>
            ))}
          </div>
        )}
      </section>
      <p className="text-xs text-brand-muted">
        Le code de remise doit être fourni par l’acheteur au moment de la remise physique. Ne le demande pas à
        l’avance et ne confirme jamais une livraison non effectuée.
      </p>
    </div>
  );
}
