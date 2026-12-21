"use client";
import { useState } from "react";
import { MapPin, Package, Navigation } from "lucide-react";
import Link from "next/link";
import Scene from "@/components/account/Scene";
import Progress from "./Progress";
import {
  ClaimDeliveryButton,
  DeliveryCodeForm,
  DeliveryStepButton,
  DeliveryIncidentForm,
} from "./DriverActions";

export type AvailableDelivery = {
  delivery_id: string;
  order_id: string;
  order_number: string;
  pickup_address: string | null;
  created_at: string;
  requested_at: string;
};

export type AssignedDelivery = {
  agreedTotal?: number;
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

export function Problem() {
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

function Route({ address }: { address?: string | null }) {
  if (!address) return null;
  return (
    <a
      className="desk-button my-2"
      href={"https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(address)}
      target="_blank"
      rel="noreferrer"
    >
      <Navigation size={16} /> Itinéraire Google Maps
    </a>
  );
}
export default function Board({
  assigned,
  available,
  driver,
  assignedError,
  availableError,
}: {
  assigned: AssignedDelivery[];
  available: AvailableDelivery[];
  driver: { full_name: string; vehicle_type: string | null };
  assignedError: boolean;
  availableError: boolean;
}) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("all");
  const match = (...parts: (string | null)[]) =>
    parts.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const mine = assigned.filter(
    (d) =>
      (stage === "all" || stage === d.status) && match(d.order_number, d.pickup_address, d.delivery_address),
  );
  const offers = available.filter((d) => match(d.order_number, d.pickup_address));
  const stages = [
    ["all", "Toutes"],
    ["available", "Disponibles"],
    ["assigned", "À récupérer"],
    ["picked_up", "Collectées"],
    ["in_transit", "En route"],
    ["failed", "Incidents"],
  ];
  return (
    <div className="space-y-5 [overflow-wrap:anywhere]">
      <div className="desk-banner">
        <div>
          <span className="desk-eyebrow">{driver.full_name}</span>
          <h2>Mes missions</h2>
          <p className="text-xs">
            {driver.vehicle_type} · {assigned.filter((d) => d.status !== "failed").length} en cours
          </p>
        </div>
        <Scene />
      </div>
      <div className="grid gap-3">
        <input
          type="search"
          className="w-full rounded-2xl border border-brand-border bg-brand-surface p-3 text-base"
          placeholder="Commande ou quartier"
          aria-label="Chercher une livraison"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <nav aria-label="Étapes de ma tournée" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {stages.map(([id, title]) => (
            <button
              key={id}
              aria-pressed={stage === id}
              className={"desk-button " + (stage === id ? "solid" : "")}
              onClick={() => setStage(id)}
            >
              {title} ·{" "}
              {id === "available"
                ? availableError
                  ? "—"
                  : available.length
                : id === "all"
                  ? availableError || assignedError
                    ? "—"
                    : available.length + assigned.length
                  : assignedError
                    ? "—"
                    : assigned.filter((d) => d.status === id).length}
            </button>
          ))}
        </nav>
      </div>
      {stage !== "available" && (
        <section className="revant-driver-section rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Mes livraisons attribuées</h2>
            <span className="text-xs text-brand-muted">{assignedError ? "—" : mine.length}</span>
          </div>
          {assignedError ? (
            <Problem />
          ) : mine.length === 0 ? (
            <p className="mt-3 text-sm text-brand-muted">Aucune mission attribuée dans cette sélection.</p>
          ) : (
            <div className="mt-3 space-y-3">
              {mine.map((delivery) => (
                <article
                  key={delivery.delivery_id}
                  className="revant-driver-mission rounded-xl border border-[var(--brand-border)] p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">Commande {delivery.order_number}</p>
                      {delivery.agreedTotal !== undefined && delivery.status !== "failed" && (
                        <p className="mt-2 rounded-xl bg-brand-bg p-3 text-sm font-semibold">
                          Total convenu à la remise · {delivery.agreedTotal.toLocaleString("fr-FR")} FCFA
                        </p>
                      )}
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
                  {delivery.status !== "failed" && (
                    <Route
                      address={
                        delivery.status === "assigned" ? delivery.pickup_address : delivery.delivery_address
                      }
                    />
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
                    {delivery.status === "in_transit" && (
                      <DeliveryCodeForm deliveryId={delivery.delivery_id} />
                    )}
                    {delivery.status !== "failed" && (
                      <DeliveryIncidentForm deliveryId={delivery.delivery_id} />
                    )}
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
      )}
      {(stage === "all" || stage === "available") && (
        <section className="revant-driver-section rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Livraisons disponibles</h2>
            <span className="text-xs text-brand-muted">{availableError ? "—" : offers.length}</span>
          </div>
          {availableError ? (
            <Problem />
          ) : offers.length === 0 ? (
            <p className="mt-3 text-sm text-brand-muted">Aucune offre dans cette sélection.</p>
          ) : (
            <div className="mt-3 space-y-3">
              {offers.map((delivery) => (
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
                  <Route address={delivery.pickup_address} />
                  <ClaimDeliveryButton deliveryId={delivery.delivery_id} />
                </article>
              ))}
            </div>
          )}
        </section>
      )}
      <p className="text-xs text-brand-muted">
        Le code de remise doit être fourni par l’acheteur au moment de la remise physique. Ne le demande pas à
        l’avance et ne confirme jamais une livraison non effectuée.
      </p>
    </div>
  );
}
