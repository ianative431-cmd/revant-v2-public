"use client";
import { useState, type ComponentProps } from "react";
import { Search, PackageOpen } from "lucide-react";
import Link from "next/link";
import ProductManageRow from "./ProductManageRow";
type Row = ComponentProps<typeof ProductManageRow>;
const filters = {
  all: "Toutes",
  active: "En ligne",
  stock: "Stock épuisé",
  pending: "À finaliser",
  draft: "Brouillons",
  rejected: "Refusées",
  archived: "Archivées",
};
function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}
export default function Inventory({
  initial,
  products,
  shopStatus,
}: {
  initial?: string;
  products: Row["product"][];
  shopStatus: Row["shopStatus"];
}) {
  const [filter, setFilter] = useState(initial && Object.hasOwn(filters, initial) ? initial : "all");
  const [query, setQuery] = useState("");
  const term = normalize(query);
  const results = term
    ? products.filter((p) => normalize(p.name + " " + (p.categoryName ?? "")).includes(term))
    : products;
  const matches = (p: Row["product"], key: string) =>
    key === "all" || p.status === key || (key === "stock" && p.status === "active" && p.stock_quantity <= 0);
  const visible = results.filter((p) => matches(p, filter));
  return (
    <>
      {products.length > 0 && (
        <>
          <label className="desk-search">
            <Search size={19} />
            <input
              type="search"
              aria-label="Rechercher une annonce"
              placeholder="Produit ou catégorie"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="desk-tabs" role="group" aria-label="Filtrer les annonces">
            {Object.entries(filters).map(([key, label]) => {
              if (key !== filter && key !== "all" && !products.some((p) => matches(p, key))) return null;
              return (
                <button key={key} aria-pressed={key === filter} onClick={() => setFilter(key)}>
                  {label} <span>{results.filter((p) => matches(p, key)).length}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {visible.length ? (
        <div className="desk-grid">
          {visible.map((product) => (
            <ProductManageRow key={product.id + product.status} product={product} shopStatus={shopStatus} />
          ))}
        </div>
      ) : (
        <section className="desk-empty desk-card">
          <span className="desk-mark">
            <PackageOpen />
          </span>
          <h2 className="desk-title mb-4">
            {products.length ? "Aucune annonce correspondante" : "Aucune annonce pour l’instant"}
          </h2>
          {products.length ? (
            <button
              className="desk-button solid"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
            >
              Réinitialiser
            </button>
          ) : (
            <Link href="/compte/boutique/produits/nouveau" className="desk-button solid">
              Créer une annonce
            </Link>
          )}
        </section>
      )}
    </>
  );
}
