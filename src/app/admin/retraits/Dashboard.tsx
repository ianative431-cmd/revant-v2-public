"use client";
import { dayStart, DAY_MS } from "@/lib/niamey-calendar.mjs";
import { useState, useSyncExternalStore } from "react";
import {
  ArrowUpRight,
  Clock3,
  CheckCheck,
  Layers,
  Wifi,
  SlidersHorizontal,
  Wallet,
  ChevronDown,
} from "lucide-react";
import Link from "../CoreNavLink";
import type { Database } from "@/types/database";

type Row = Pick<
  Database["public"]["Tables"]["payouts"]["Row"],
  | "id"
  | "seller_id"
  | "amount"
  | "currency"
  | "status"
  | "provider"
  | "destination_type"
  | "requested_at"
  | "approved_at"
  | "paid_at"
  | "failure_reason"
> & { reference: string | null };
const labels = {
  pending: "En attente",
  approved: "Approuvé",
  processing: "En traitement",
  paid: "Payé",
  failed: "Échec",
  cancelled: "Annulé",
  rejected: "Refusé",
};
const groups = ["En attente", "En cours", "Payés", "Non aboutis"];
const group = (s: Row["status"]) =>
  s === "pending" ? 0 : s === "approved" || s === "processing" ? 1 : s === "paid" ? 2 : 3;
const date = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("fr-FR", {
        timeZone: "Africa/Niamey",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
const num = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener("revant-card", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("revant-card", listener);
  };
}

function Visa({ owner }: { owner: string }) {
  const storage = "revant:visa-display:" + owner;
  const card = useSyncExternalStore(
    subscribe,
    () => {
      try {
        const value = localStorage.getItem(storage);
        return value && /^[PE]\d{4}$/.test(value) ? value : "";
      } catch {
        return "";
      }
    },
    () => "",
  );
  const last = card.slice(1);
  const business = card.startsWith("E");
  const [edit, setEdit] = useState(false);
  const [notice, setNotice] = useState("");
  function save(digits: string, company: boolean) {
    try {
      if (digits) localStorage.setItem(storage, (company ? "E" : "P") + digits);
      else localStorage.removeItem(storage);
      window.dispatchEvent(new Event("revant-card"));
      setEdit(false);
      setNotice(digits ? "Enregistrée sur cet appareil." : "Carte masquée.");
    } catch {
      setNotice("Stockage local indisponible.");
    }
  }
  return (
    <section className="wd-bank">
      <div className="wd-row">
        <h2>Ma carte</h2>
        <button type="button" aria-expanded={edit} onClick={() => setEdit(!edit)}>
          <SlidersHorizontal size={16} />
          {edit ? "Fermer" : last ? "Modifier" : "Configurer"}
        </button>
      </div>
      <div className="wd-visa">
        <div>
          <b>Revant</b>
          <i>VISA</i>
        </div>
        <div>
          <span className="wd-chip" />
          <Wifi size={22} style={{ transform: "rotate(90deg)" }} />
        </div>
        <strong>••••　••••　••••　{last || "••••"}</strong>
        <small>{last ? (business ? "Entreprise" : "Personnelle") : "Carte à configurer"}</small>
      </div>
      {edit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const digits = String(f.get("digits"));
            if (/^\d{4}$/.test(digits)) save(digits, f.get("kind") === "E");
          }}
        >
          <label>
            Usage
            <select name="kind" defaultValue={business ? "E" : "P"}>
              <option value="P">Personnelle</option>
              <option value="E">Entreprise</option>
            </select>
          </label>
          <label>
            4 derniers chiffres
            <input
              type="text"
              name="digits"
              autoComplete="off"
              inputMode="numeric"
              required
              pattern="[0-9]{4}"
              maxLength={4}
              defaultValue={last}
            />
          </label>
          <button className="sa-primary-button">Enregistrer</button>
          {last && (
            <button type="button" onClick={() => save("", false)}>
              Retirer de cet appareil
            </button>
          )}
        </form>
      )}
      <p role="status">{notice}</p>
      <p>Repère visuel sur cet appareil. Aucun virement vers cette carte.</p>
    </section>
  );
}

export default function Dashboard({ rows, owner, now }: { rows: Row[]; owner: string | null; now: number }) {
  const currencies = [...new Set(rows.map((r) => r.currency))];
  const [currency, choose] = useState(currencies.includes("XOF") ? "XOF" : (currencies[0] ?? "XOF"));
  const [period, range] = useState(30);
  const [filter, pick] = useState(-1);
  const day = DAY_MS;
  const end = dayStart(now) + day;
  const start = end - period * day;
  const data = rows.filter(
    (r) =>
      r.currency === currency && Date.parse(r.requested_at) >= start && Date.parse(r.requested_at) <= now,
  );
  const counts = groups.map((_, i) => data.filter((r) => group(r.status) === i).length);
  const sum = (idx: number) =>
    num(data.reduce((n, r) => n + (idx === -1 || group(r.status) === idx ? Number(r.amount) : 0), 0));
  const series = Array.from(
    { length: period },
    (_, i) => data.filter((r) => Math.floor((Date.parse(r.requested_at) - start) / day) === i).length,
  );
  const max = Math.max(1, ...series);
  const line = series
    .map((n, i) => (i ? "L" : "M") + (i * 300) / (period - 1) + " " + (85 - (76 * n) / max))
    .join(" ");
  const slices = counts.map(
    (n, i) =>
      "var(--c" + i + ") 0 " + (counts.slice(0, i + 1).reduce((a, b) => a + b, 0) * 100) / data.length + "%",
  );
  const items = data.filter((r) => filter === -1 || group(r.status) === filter);
  return (
    <section className="wd">
      <header className="wd-row">
        <div>
          <h1>Retraits</h1>
          <p>Demandes des vendeurs · 100 dernières demandes au maximum</p>
        </div>
        <div className="wd-row">
          <select aria-label="Devise" value={currency} onChange={(e) => choose(e.target.value)}>
            {(currencies.length ? currencies : ["XOF"]).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select aria-label="Période" value={period} onChange={(e) => range(+e.target.value)}>
            {[7, 30, 90].map((n) => (
              <option key={n} value={n}>
                {n} derniers jours
              </option>
            ))}
          </select>
        </div>
      </header>
      <div className="wd-stats">
        {[
          ["Demandé", Wallet, -1],
          ["En attente", Clock3, 0],
          ["En cours", Layers, 1],
          ["Payé", CheckCheck, 2],
        ].map((entry) => {
          const [label, Icon, i] = entry as [string, typeof Wallet, number];
          return (
            <button
              key={label}
              type="button"
              aria-pressed={filter === i}
              onClick={() => pick(filter === i ? -1 : i)}
            >
              <span>
                <Icon size={16} />
                {label}
              </span>
              <strong>
                {sum(i)} <small>{currency}</small>
              </strong>
              <small>{i === -1 ? data.length : counts[i]} demande(s)</small>
            </button>
          );
        })}
      </div>
      <div className="wd-body">
        <div className="wd-center">
          <div className="wd-plots">
            <section className="wd-box">
              <h2>Répartition</h2>
              <div className="wd-breakdown">
                <div
                  className="wd-ring"
                  style={{
                    background: data.length ? "conic-gradient(" + slices.join(",") + ")" : "var(--rule)",
                  }}
                >
                  <div>
                    <b>{data.length}</b>
                    <small>Demandes</small>
                  </div>
                </div>
                <div>
                  {groups.map((g, i) => (
                    <button key={g} aria-pressed={filter === i} onClick={() => pick(filter === i ? -1 : i)}>
                      <i style={{ background: "var(--c" + i + ")" }} />
                      {g}
                      <b>{counts[i]}</b>
                    </button>
                  ))}
                </div>
              </div>
            </section>
            <section className="wd-box">
              <h2>Demandes par jour</h2>
              <p>{data.length ? "Pic journalier · " + max : "Aucune demande"}</p>
              <svg
                className="wd-graph"
                viewBox="0 0 300 90"
                preserveAspectRatio="none"
                role="img"
                aria-label={series.join(", ") + " demandes par jour"}
              >
                <defs>
                  <linearGradient id="wd-area" x2="0" y2="1">
                    <stop stopColor="currentColor" stopOpacity=".6" />
                    <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
                  </linearGradient>
                </defs>
                <path d={line + " L300 90 H0Z"} fill="url(#wd-area)" />
                <path
                  d={line}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              <div className="wd-row">
                {[start, end - day].map((t) => (
                  <small key={t}>
                    {new Date(t).toLocaleDateString("fr-FR", {
                      timeZone: "Africa/Niamey",
                      day: "numeric",
                      month: "short",
                    })}
                  </small>
                ))}
              </div>
            </section>
          </div>
          <section className="wd-box">
            <div className="wd-row">
              <h2>
                {filter < 0 ? "Historique" : groups[filter]} · {items.length}
              </h2>
              {filter >= 0 && <button onClick={() => pick(-1)}>Toutes les demandes</button>}
            </div>
            {items.length === 0 && <p className="py-6">Aucun retrait pour cette sélection.</p>}
            {items.map((r) => (
              <details key={r.id}>
                <summary>
                  <div>
                    <b>#{r.id.slice(0, 8)}</b>
                    <p>{date(r.requested_at)}</p>
                  </div>
                  <span>
                    <i style={{ background: "var(--c" + group(r.status) + ")" }} />
                    {labels[r.status]}
                  </span>
                  <b>
                    {num(r.amount)} {r.currency}
                  </b>
                  <ChevronDown size={15} />
                </summary>
                <dl>
                  {[
                    ["Vendeur", r.seller_id.slice(0, 8)],
                    ["Prestataire", r.provider],
                    ["Destination", r.destination_type],
                    ["Référence", r.reference],
                    ["Approuvé le", date(r.approved_at)],
                    ["Payé le", date(r.paid_at)],
                    ["Motif", r.failure_reason],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v || "—"}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
          </section>
        </div>
        <aside className="wd-side">
          {owner && <Visa key={owner} owner={owner} />}
          <section className="wd-box">
            <h2>Activité récente</h2>
            {data.slice(0, 4).map((r) => (
              <div key={r.id} className="wd-event">
                <i style={{ background: "var(--c" + group(r.status) + ")" }} />
                <div>
                  <b>
                    {labels[r.status]} · {num(r.amount)} {currency}
                  </b>
                  <p>{date(r.requested_at)}</p>
                </div>
              </div>
            ))}
            {!data.length && <p>Aucune activité sur la période.</p>}
            <Link href="/admin/finance" className="sa-primary-button">
              Ouvrir Finance <ArrowUpRight size={17} />
            </Link>
          </section>
        </aside>
      </div>
    </section>
  );
}
