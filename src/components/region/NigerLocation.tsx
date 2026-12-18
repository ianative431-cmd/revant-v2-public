"use client";

import { useState, useSyncExternalStore } from "react";
import { locations, readLocation, regions } from "@/lib/niger.mjs";
import { useRegion } from "./RegionalProvider";

const key = "revant-niger-location-v1";
const field =
  "mt-1.5 w-full min-h-12 rounded-xl border border-brand-border bg-brand-surface px-3 py-2 text-base font-medium text-brand-text focus-visible:outline-2 focus-visible:outline-brand-accent";
const caption = "block text-sm font-semibold";
const manual = "__manual__";

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  return () => window.removeEventListener("storage", refresh);
}

function snapshot() {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function clearLocation() {
  try {
    localStorage.removeItem(key);
  } catch {
    /* Device storage disabled. */
  }
}

export default function NigerLocation({ checkoutId }: { checkoutId?: string }) {
  const { country, t } = useRegion();
  const saved = useSyncExternalStore(subscribe, snapshot, () => "");
  const [edited, setEdited] = useState<{ region: string; city: string } | null>(null);
  const [message, setMessage] = useState("");
  const checkout = Boolean(checkoutId);
  const niger = country === "NE";
  const { region, city } = edited ?? readLocation(niger ? saved : "");
  const custom = checkout && (!niger || !region || city === manual);

  function choose(region: string, city: string) {
    setEdited({ region, city });
    // A one-off delivery must never overwrite the buyer's preferred city.
    if (checkout) return;
    try {
      if (region) localStorage.setItem(key, region + "|" + city);
      else localStorage.removeItem(key);
      setMessage("Choix enregistré sur cet appareil.");
    } catch {
      setMessage("Stockage indisponible. Ce choix est temporaire.");
    }
  }

  if (!niger && !checkout) return null;
  return (
    <div className="space-y-3">
      {niger && (
        <label className={caption}>
          {t("Région du Niger")}
          <select
            name={checkout ? "nigerRegion" : undefined}
            value={region}
            onChange={(event) => choose(event.target.value, "")}
            className={field}
          >
            <option value="">{t(checkout ? "Saisir la ville manuellement" : "Choisir une région")}</option>
            {regions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {niger && (region || !checkout) && (
        <label className={caption}>
          {t("Ville ou commune")}
          <select
            id={custom ? undefined : checkoutId}
            name={checkout && !custom ? "city" : undefined}
            disabled={!region}
            required={checkout}
            value={city}
            className={field + " disabled:opacity-60"}
            onChange={(event) => choose(region, event.target.value)}
          >
            <option value="">{t("Choisir une ville")}</option>
            {locations(region).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            {checkout && <option value={manual}>{t("Autre localité")}</option>}
          </select>
        </label>
      )}
      {custom && (
        <label className={caption} key={region}>
          {t("Ville de livraison")}
          <input
            id={checkoutId}
            name="city"
            required
            minLength={2}
            maxLength={region ? 97 - region.length : 100}
            autoComplete="address-level2"
            placeholder={t("Ville")}
            className={field}
          />
        </label>
      )}
      {!checkout && (
        <div className="space-y-1 text-xs leading-relaxed text-brand-muted">
          <p>{t("Ta ville sera proposée à la commande. Tu pourras la modifier.")}</p>
          <p role="status">{message && t(message)}</p>
          <p>
            {t("Données géographiques")} ·{" "}
            <a
              className="underline"
              href="https://data.humdata.org/dataset/cod-ab-ner"
              target="_blank"
              rel="noreferrer"
            >
              IGNN / OCHA Niger
            </a>{" "}
            ·{" "}
            <a
              className="underline"
              href="https://creativecommons.org/licenses/by/3.0/igo/"
              target="_blank"
              rel="noreferrer"
            >
              CC BY 3.0 IGO
            </a>
          </p>
        </div>
      )}
    </div>
  );
}
