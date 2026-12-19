"use client";
import { useState } from "react";
const labels: Record<string, string> = {
  unassigned: "Non attribuée",
  assigned: "Attribuée",
  picked_up: "Récupérée",
  in_transit: "En transit",
  delivered: "Livrée",
  failed: "Incident",
  cancelled: "Annulée",
};
type Row = {
  id: string;
  number: string;
  status: string;
  company?: string;
  companyId: string | null;
  driver?: string;
  vehicle?: string | null;
  driverId: string | null;
  ready: boolean;
  dates: (string | null)[];
};
type Driver = { id: string; full_name: string; vehicle_type: string | null; company_id: string | null };
export default function Fleet({
  rows,
  active,
  dispatch,
}: {
  rows: Row[];
  active: Driver[];
  dispatch: (form: FormData) => Promise<void>;
}) {
  const [q, search] = useState(""),
    [focus, filter] = useState("Toutes");
  const filters: Record<string, (r: Row) => boolean> = {
    Toutes: () => true,
    "À attribuer": (r) => r.ready,
    "En cours": (r) => ["assigned", "picked_up", "in_transit"].includes(r.status),
    Incidents: (r) => r.status === "failed",
    Livrées: (r) => r.status === "delivered",
  };
  const visible = rows.filter(
    (r) =>
      filters[focus](r) &&
      [r.number, r.driver, r.company, labels[r.status]]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const load = (id: string) => rows.filter((r) => filters["En cours"](r) && r.driverId === id).length;
  return (
    <>
      <nav>
        {Object.entries(filters).map(([name, test]) => (
          <button key={name} aria-pressed={focus === name} onClick={() => filter(name)}>
            {name} · {rows.filter(test).length}
          </button>
        ))}
      </nav>
      <input
        type="search"
        placeholder="Commande, livreur, transporteur, statut"
        aria-label="Filtrer les missions"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <details>
        <summary>Charge par livreur actif</summary>
        {active.map((d) => (
          <p key={d.id}>
            {d.full_name} · {d.vehicle_type || "Véhicule non renseigné"} · {load(d.id)} en cours
          </p>
        ))}
      </details>
      {!visible.length && <p>Aucune mission dans cette sélection.</p>}
      {visible.map((r) => (
        <details key={r.id}>
          <summary>
            <strong>#{r.number}</strong>
            <span>{labels[r.status] || r.status}</span>
            <span>{r.driver || "Sans livreur"}</span>
          </summary>
          <p>{[r.company, r.vehicle].filter(Boolean).join(" · ")}</p>
          {r.dates.map(
            (d, i) =>
              d && (
                <p key={i}>
                  {["Demande", "Attribution", "Collecte", "Remise"][i]} ·{" "}
                  {new Date(d).toLocaleString("fr-FR", { timeZone: "Africa/Niamey" })}
                </p>
              ),
          )}
          {r.ready && (
            <form
              action={dispatch}
              onSubmit={(e) => {
                if (
                  !confirm("Confirmer l’attribution de la commande " + r.number + " au livreur sélectionné ?")
                )
                  e.preventDefault();
              }}
            >
              <input type="hidden" name="mission" value={r.id} />
              <select required name="courier" aria-label="Livreur actif" defaultValue="">
                <option disabled value="">
                  Choisir un livreur
                </option>
                {active
                  .filter((d) => !r.companyId || r.companyId === d.company_id)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} · {d.vehicle_type} · {d.id.slice(0, 6)} · {load(d.id)} en cours
                    </option>
                  ))}
              </select>
              <button>Attribuer</button>
            </form>
          )}
        </details>
      ))}
    </>
  );
}
