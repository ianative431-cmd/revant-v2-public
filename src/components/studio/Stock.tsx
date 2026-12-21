import type { stockOf } from "@/server/studio/access";
import css from "./studio.module.css";
export function Stock({ stock }: { stock: Awaited<ReturnType<typeof stockOf>> }) {
  const low = stock.filter((p) => p.stock_quantity <= p.threshold);
  return (
    <>
      <div className={css.note}>
        {low.length ? low.length + " référence(s) à réapprovisionner" : "Aucune alerte de stock"}
      </div>
      <details data-inline-section="" open={stock.length <= 8}>
        <summary>Stock par référence ({stock.length})</summary>
        {stock.map((p) => (
          <div key={p.id} className={css.line}>
            <div>
              <b>{p.name}</b>
              <small>
                Seuil {p.threshold} · {p.stock_quantity <= p.threshold ? "À réapprovisionner" : "Disponible"}
              </small>
              {p.size_stock && typeof p.size_stock === "object" && (
                <small>
                  {Object.entries(p.size_stock)
                    .filter(([, v]) => typeof v === "number")
                    .map(([k, v]) => k + " × " + v)
                    .join(" · ")}
                </small>
              )}
            </div>
            <strong>{p.stock_quantity} en stock</strong>
          </div>
        ))}
      </details>
    </>
  );
}
export function Result({ result }: { result?: string }) {
  return result ? (
    <div role="status" className={css.note}>
      {result === "ok"
        ? "Modification enregistrée."
        : "Action indisponible. Vérifie le statut, les limites et les informations saisies."}
    </div>
  ) : null;
}
