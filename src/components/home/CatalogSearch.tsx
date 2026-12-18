"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import { filterBound } from "../../../public/offline/region.js";
import Form from "next/form";
import Link from "next/link";
import { Search, SlidersVertical, X } from "lucide-react";
import { useRef } from "react";

type Props = { term: string; category: string; options: string };

export default function CatalogSearch({ term, category, options }: Props) {
  const { t, currency, filterRate } = useRegion();
  const converted = currency !== "XOF" && filterRate !== null;
  const filters = new URLSearchParams(options);
  const dialog = useRef<HTMLDialogElement>(null);
  const query = useRef<HTMLInputElement>(null);
  const min = useRef<HTMLInputElement>(null);
  const max = useRef<HTMLInputElement>(null);
  const categoryField = category && <input type="hidden" name="categorie" value={category} />;
  const clear = new URLSearchParams();
  if (term) clear.set("q", term);
  if (category) clear.set("categorie", category);

  return (
    <div className="catalog-search">
      <Form action="/" role="search">
        {categoryField}
        {Array.from(filters).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <button aria-label={t("Rechercher")} type="submit">
          <Search size={21} aria-hidden />
        </button>
        <input
          type="search"
          name="q"
          ref={query}
          enterKeyHint="search"
          defaultValue={term}
          maxLength={120}
          placeholder={t("Rechercher un article")}
          aria-label={t("Rechercher des produits")}
        />
      </Form>
      <button
        className="catalog-filter-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-label={options ? t("Modifier les filtres") : t("Filtrer et trier")}
        data-filtered={!!options}
        onClick={() => dialog.current?.showModal()}
      >
        <SlidersVertical aria-hidden size={21} />
      </button>
      <dialog
        className="catalog-dialog"
        ref={dialog}
        aria-labelledby="filter-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <Form
          action="/"
          onSubmit={(event) => {
            const field = event.currentTarget.elements.namedItem("q") as HTMLInputElement;
            field.value = query.current?.value.trim() || "";
            if (converted) {
              for (const key of ["min","max"] as const) {
                const input = key === "min" ? min.current : max.current;
                const hidden = event.currentTarget.elements.namedItem(key) as HTMLInputElement;
                if (input) hidden.value = input.value === "" ? "" : String(filterBound(input.valueAsNumber, key, filterRate));
              }
            }
            dialog.current?.close();
          }}
        >
          <div className="flex items-center justify-between">
            <h2 id="filter-title">{t("Filtres et tri")}</h2>
            <button type="button" aria-label={t("Fermer")} onClick={() => dialog.current?.close()}>
              <X size={21} />
            </button>
          </div>
          {categoryField}
          <input type="hidden" name="q" defaultValue={term} />
          <label>
            {t("Trier par")}
            <select name="tri" defaultValue={filters.get("tri") || ""}>
              <option value="">{t("Nouveautés")}</option>
              <option value="asc">{t("Prix croissant")}</option>
              <option value="desc">{t("Prix décroissant")}</option>
            </select>
          </label>
          <fieldset
            onInput={() => {
              if (min.current && max.current)
                max.current.setCustomValidity(
                  min.current.valueAsNumber > max.current.valueAsNumber
                    ? t("Le maximum doit être supérieur ou égal au minimum.")
                    : "",
                );
            }}
          >
            <legend>{converted ? t("Prix en")+" "+currency : t("Prix en F CFA")}</legend>
            <div className="flex gap-3">
              {(["min", "max"] as const).map((key) => (
                <label key={key + (converted ? currency : "XOF")}>
                  {converted && <input type="hidden" name={key} />}
                  {key === "min" ? t("Minimum") : t("Maximum")}
                  <input
                    ref={key === "min" ? min : max}
                    name={converted ? undefined : key}
                    type="number"
                    min={0}
                    max={converted ? (9999999999 * filterRate).toFixed(2) : 9999999999}
                    step={converted ? "0.01" : "1"}
                    inputMode={converted ? "decimal" : "numeric"}
                    placeholder={key === "min" ? "0" : t("Libre")}
                    defaultValue={converted && filters.has(key) ? (Number(filters.get(key)) * filterRate).toFixed(2) : filters.get(key) || ""}
                  />
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="stock" value="1" defaultChecked={filters.has("stock")} />
            {t("En stock uniquement")}
          </label>
          <div className="flex items-center justify-between gap-3">
            <Link
              href={clear.size ? "/?" + clear : "/"}
              onClick={() => {
                max.current?.setCustomValidity("");
                dialog.current?.querySelector("form")?.reset();
                dialog.current?.close();
              }}
            >
              {t("Réinitialiser")}
            </Link>
            <button className="market-cta" type="submit">
              {t("Appliquer")}
            </button>
          </div>
        </Form>
      </dialog>
    </div>
  );
}
