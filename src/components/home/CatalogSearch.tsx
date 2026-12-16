"use client";

import Form from "next/form";
import Link from "next/link";
import { Search, SlidersVertical, X } from "lucide-react";
import { useRef } from "react";

type Props = { term: string; category: string; options: string };

export default function CatalogSearch({ term, category, options }: Props) {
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
        <button aria-label="Rechercher" type="submit">
          <Search size={21} aria-hidden />
        </button>
        <input
          type="search"
          name="q"
          ref={query}
          enterKeyHint="search"
          defaultValue={term}
          maxLength={120}
          placeholder="Rechercher un article"
          aria-label="Rechercher des produits"
        />
      </Form>
      <button
        className="catalog-filter-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-label={options ? "Modifier les filtres" : "Filtrer et trier"}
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
            dialog.current?.close();
          }}
        >
          <div className="flex items-center justify-between">
            <h2 id="filter-title">Filtres et tri</h2>
            <button type="button" aria-label="Fermer" onClick={() => dialog.current?.close()}>
              <X size={21} />
            </button>
          </div>
          {categoryField}
          <input type="hidden" name="q" defaultValue={term} />
          <label>
            Trier par
            <select name="tri" defaultValue={filters.get("tri") || ""}>
              <option value="">Nouveautés</option>
              <option value="asc">Prix croissant</option>
              <option value="desc">Prix décroissant</option>
            </select>
          </label>
          <fieldset
            onInput={() => {
              if (min.current && max.current)
                max.current.setCustomValidity(
                  min.current.valueAsNumber > max.current.valueAsNumber
                    ? "Le maximum doit être supérieur ou égal au minimum."
                    : "",
                );
            }}
          >
            <legend>Prix en F CFA</legend>
            <div className="flex gap-3">
              {(["min", "max"] as const).map((key) => (
                <label key={key}>
                  {key === "min" ? "Minimum" : "Maximum"}
                  <input
                    ref={key === "min" ? min : max}
                    name={key}
                    type="number"
                    min={0}
                    max={9999999999}
                    inputMode="numeric"
                    placeholder={key === "min" ? "0" : "Libre"}
                    defaultValue={filters.get(key) || ""}
                  />
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="stock" value="1" defaultChecked={filters.has("stock")} />
            En stock uniquement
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
              Réinitialiser
            </Link>
            <button className="market-cta" type="submit">
              Appliquer
            </button>
          </div>
        </Form>
      </dialog>
    </div>
  );
}
