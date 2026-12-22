"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import { LocalTabLink as Link } from "./LocalTabs";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";

type SettingsSearchEntry = {
  href: string;
  label: string;
  description: string;
  group: string;
  keywords: string;
};

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr");
}

export default function SettingsSearch({ entries }: { entries: SettingsSearchEntry[] }) {
  const { t } = useRegion();
  const [query, setQuery] = useState("");
  const normalizedQuery = normalize(query.trim());
  const index = useMemo(
    () =>
      entries.map((entry) => ({
        entry,
        text: normalize(`${entry.label} ${entry.description} ${entry.group} ${entry.keywords}`),
      })),
    [entries],
  );
  const results = useMemo(() => {
    if (!normalizedQuery) return [];
    return index.filter(({ text }) => text.includes(normalizedQuery)).map(({ entry }) => entry);
  }, [index, normalizedQuery]);

  return (
    <section className="mb-7" aria-label={t("Recherche dans les paramètres")}>
      <label className="flex min-h-12 items-center gap-3 rounded-2xl border border-brand-border bg-brand-surface px-4 shadow-sm focus-within:border-brand-accent focus-within:ring-2 focus-within:ring-brand-accent/15">
        <Search size={19} className="shrink-0 text-brand-muted" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          placeholder={t("Rechercher un paramètre…")}
          aria-label={t("Rechercher dans les paramètres")}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent py-3 text-sm text-brand-text outline-none placeholder:text-brand-muted"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="min-h-11 rounded-lg px-2 py-1 text-xs font-semibold text-brand-accent"
          >
            {t("Effacer")}
          </button>
        )}
      </label>
      {normalizedQuery && (
        <div
          className="mt-3 overflow-hidden rounded-2xl border border-brand-border bg-brand-surface"
          aria-live="polite"
        >
          {results.length ? (
            results.map((entry) => (
              <Link
                prefetch={false}
                key={entry.href + entry.label}
                href={entry.href}
                className="block border-b border-brand-border px-4 py-3 last:border-b-0 hover:bg-brand-bg"
              >
                <span className="block text-sm font-semibold text-brand-text">{entry.label}</span>
                <span className="mt-1 block text-xs text-brand-muted">{entry.description}</span>
                <span className="mt-1 block text-[10px] font-bold uppercase tracking-wider text-brand-accent">
                  {entry.group}
                </span>
              </Link>
            ))
          ) : (
            <p className="px-4 py-4 text-sm text-brand-muted">
              {t(t("Aucun paramètre ne correspond à"))} « {query} ».
            </p>
          )}
        </div>
      )}
    </section>
  );
}
