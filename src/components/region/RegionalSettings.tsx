"use client";

import { useState } from "react";
import NigerLocation, { clearLocation } from "./NigerLocation";
import { Check, ChevronDown, RotateCcw } from "lucide-react";
import {
  COUNTRIES,
  REGIONS,
  LANGUAGES,
  parseRegion,
  floatingCurrency,
  XOF_PER_EURO,
} from "../../../public/offline/region.js";
import { useRegion } from "./RegionalProvider";

function Choice({
  name,
  title,
  options,
}: {
  name: "language" | "currency";
  title: string;
  options: string[][];
}) {
  const region = useRegion();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{title}</legend>
      <div className={name === "language" ? "grid grid-cols-3 gap-1.5" : "grid grid-cols-2 gap-2"}>
        {options.map(([value, label, detail]) => {
          const active = region[name] === value;
          return (
            <label key={value} className="relative cursor-pointer">
              <input
                className="peer sr-only"
                type="radio"
                name={name}
                value={value}
                checked={active}
                onChange={() => region.update({ [name]: value })}
              />
              <span className="flex min-h-12 items-center flex-wrap justify-between gap-1 rounded-xl border border-brand-border px-2 py-3 text-xs sm:px-3 sm:text-sm font-semibold peer-checked:border-brand-accent peer-checked:bg-brand-accent/5 peer-focus-visible:outline-2 peer-focus-visible:outline-brand-accent">
                <span lang={name === "language" ? value : undefined}>
                  {label}
                  {detail && <span className="block text-xs font-normal text-brand-muted">{detail}</span>}
                </span>
                {active && (
                  <Check size={17} strokeWidth={2.5} className="shrink-0 text-brand-accent" aria-hidden />
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function RegionalSettings() {
  const [reset, setReset] = useState(0);
  const { t, country, currency, locale, money, original, saved, update, rates, loading } = useRegion();

  return (
    <div className="space-y-3">
      <Choice name="language" title={t("Langue de l’interface")} options={Object.entries(LANGUAGES)} />
      <label className="block text-sm font-semibold">
        {t("Pays de référence")}
        <span className="relative mt-2 block">
          <select
            value={country}
            onChange={(event) => update({ country: event.target.value })}
            className="min-h-12 w-full cursor-pointer appearance-none rounded-xl border border-brand-border bg-brand-surface px-3 pr-10 text-base font-medium focus-visible:outline-2 focus-visible:outline-brand-accent"
          >
            {COUNTRIES.map((code) => (
              <option key={code} value={code}>
                {t(REGIONS.get(code)![0])}
              </option>
            ))}
          </select>
          <ChevronDown
            size={18}
            aria-hidden
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
          />
        </span>
        <span className="mt-1.5 block text-xs font-normal text-brand-muted">
          {t("Format des nombres et indicatif téléphonique. Ton adresse reste inchangée.")}
        </span>
      </label>
      {country === "NE" && <NigerLocation key={reset} />}
      <Choice
        name="currency"
        title={t("Devise d’affichage")}
        options={[
          ["XOF", "XOF", t("Franc CFA")],
          ["EUR", "EUR", "Euro"],
          ["USD", "USD", t("Dollar américain")],
          ["NGN", "NGN", t("Naira nigérian")],
        ]}
      />
      <div className="rounded-xl bg-brand-bg p-4" aria-live="polite">
        <p className="text-xs font-semibold text-brand-muted">{t("Exemple de prix")}</p>
        <p className="mt-1 text-xl font-bold tabular-nums">{money(10000, "XOF")}</p>
        {currency === "EUR" && (
          <p className="mt-1 text-xs">
            {original(10000, "XOF")} · 1 EUR = {XOF_PER_EURO.toLocaleString(locale)} XOF
          </p>
        )}
        {floatingCurrency(currency) && (
          <p className="mt-1 text-xs leading-relaxed">
            {rates
              ? original(10000, "XOF") +
                " · " +
                t("Taux du") +
                " " +
                new Date(rates.date).toLocaleDateString(locale, { timeZone: "UTC" })
              : loading
                ? t("Recherche du taux…")
                : t("Taux indisponible. Les prix d’origine restent affichés.")}
          </p>
        )}
        <p className="mt-2 text-xs leading-relaxed text-brand-muted">
          {t("Les conversions sont indicatives. Tu paies dans la devise de la boutique.")}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"
          onClick={() => {
            clearLocation();
            setReset((n) => n + 1);
            update(parseRegion());
          }}
        >
          <RotateCcw size={15} aria-hidden />
          {t("Réinitialiser")}
        </button>
        <span role="status" className="text-xs text-brand-muted">
          {saved === null
            ? ""
            : saved
              ? t("Enregistré sur cet appareil.")
              : t("Cookies bloqués. Ce choix est temporaire.")}
        </span>
      </div>
    </div>
  );
}
