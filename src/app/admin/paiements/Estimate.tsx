"use client";

import { useState } from "react";
import { Calculator, ChevronDown } from "lucide-react";
import { estimateSale } from "@/lib/revant-pay-estimate.mjs";

export default function Estimate({ rate: configured }: { rate: number | null }) {
  const [values, setValues] = useState(["", "0", configured === null ? "" : String(configured)]);
  const [price, fee, rate] = values;
  const result = estimateSale(price, fee, rate);
  const fields = ["Articles (FCFA)", "Livraison (FCFA)", "Commission (%)"];
  return (
    <details data-inline-section="" className="group rounded-2xl border border-brand-border bg-brand-surface p-4 text-brand-text">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 text-sm font-bold">
        <Calculator size={18} className="shrink-0" />
        Simuler une vente avec Revant Pay
        <ChevronDown size={17} className="ml-auto shrink-0 group-open:rotate-180" />
      </summary>
      <p className="my-3 text-xs leading-relaxed text-brand-muted">
        La commission s’applique ici au prix des articles, hors livraison. Cette simulation ne modifie ni les
        tarifs ni les soldes.
      </p>
      {configured !== null && <button type="button" className="mb-2 min-h-11 px-2 text-sm font-semibold underline" onClick={() => setValues([price, fee, String(configured)])}>
        Reprendre le taux configuré ({configured.toLocaleString("fr-FR")} %)
      </button>}
      <div className="grid gap-3 md:grid-cols-3">
        {fields.map((title, i) => (
          <label key={title} className="grid min-w-0 gap-1 text-xs font-semibold">
            {title}
            <input
              type="text"
              inputMode={i === 2 ? "decimal" : "numeric"}
              value={values[i]}
              onChange={(e) => setValues(values.map((v, j) => (j === i ? e.target.value : v)))}
              placeholder={["Ex. 12500", "Ex. 1000", "Ex. 3,5"][i]}
              className="min-h-11 w-full min-w-0 rounded-xl border border-brand-border bg-brand-bg px-3 text-base"
            />
          </label>
        ))}
      </div>
      <div aria-live="polite" className="mt-4">
        {result ? (
          <>
            <dl className="grid gap-3 rounded-xl bg-brand-bg p-3 md:grid-cols-3">
              {[
                ["Total acheteur", result.total],
                ["Commission Revant", result.commission],
                ["Part boutique", result.seller],
              ].map(([label, amount]) => (
                <div key={label}>
                  <dt className="text-xs text-brand-muted">{label}</dt>
                  <dd className="mt-1 text-base font-bold tabular-nums">
                    {amount.toLocaleString("fr-FR")} FCFA
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-brand-muted">
              Arrondi au franc le plus proche. Frais du prestataire non inclus.
            </p>
          </>
        ) : (
          <p className="text-xs text-brand-muted">
            Saisis un prix positif et des frais en francs entiers, jusqu’à 1 milliard, avec un taux entre 0 et
            100 %.
          </p>
        )}
      </div>
    </details>
  );
}
