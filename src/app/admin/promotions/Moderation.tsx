import { studioDb } from "@/server/studio/db";
import { moderate } from "@/server/studio/actions";
export default async function Moderation({ result }: { result?: string }) {
  const db = studioDb();
  const { data, error } = await db
    .from("studio_publications")
    .select("id,shop_id,product_id,state,kind,created_at")
    .or("state.eq.pending,and(state.eq.active,ends_at.gt." + new Date().toISOString() + ")")
    .order("state", { ascending: false })
    .order("created_at")
    .limit(80);
  if (error) return <p role="alert">Modération temporairement indisponible.</p>;
  const [shops, products] = data.length
    ? await Promise.all([
        db
          .from("shops")
          .select("id,name")
          .in(
            "id",
            data.map((p) => p.shop_id),
          ),
        db
          .from("products")
          .select("id,name,status,stock_quantity")
          .in(
            "id",
            data.map((p) => p.product_id),
          ),
      ])
    : [null, null];
  const button = "min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold";
  return (
    <section className="rounded-2xl border border-current/15 p-4">
      <h2 className="text-lg font-bold">Stories et Boosts</h2>
      <p className="my-2 text-sm">
        Un Boost validé s’affiche pendant 24 h, sans facturation pendant le pilote.
      </p>
      {result && (
        <p className="py-2 font-bold" role="status">
          {result === "ok"
            ? "Décision enregistrée."
            : "Action impossible. Vérifie la boutique, son statut Pro et le stock."}
        </p>
      )}
      {!data.length && <p className="py-2 text-sm">Aucune publication à traiter.</p>}
      {data.map((post) => {
        const p = products?.data?.find((p) => p.id === post.product_id);
        return (
          <form
            action={moderate}
            key={post.id}
            className="flex flex-wrap items-center gap-3 border-t border-current/10 py-4"
          >
            <input type="hidden" name="post" value={post.id} />
            <div className="min-w-0 flex-1 basis-48">
              <strong>{p?.name ?? "Article indisponible"}</strong>
              <p className="text-sm">
                {shops?.data?.find((s) => s.id === post.shop_id)?.name} ·{" "}
                {post.kind === "story" ? "Story" : "Boost"} ·{" "}
                {post.state === "pending" ? "En attente" : "En ligne"}
              </p>
              <a
                className="inline-block py-2 underline"
                target="_blank"
                rel="noreferrer"
                href={
                  (process.env.NEXT_PUBLIC_MARKETPLACE_URL || "https://revant-v2-ui-premium.onrender.com") +
                  "/produit/" +
                  post.product_id
                }
              >
                Voir l’article
              </a>
            </div>
            {post.state === "pending" ? (
              <>
                <button className={button} name="operation" value="decline">
                  Refuser
                </button>
                <button
                  disabled={!p || p.status !== "active" || p.stock_quantity < 1}
                  className={button + " disabled:opacity-50"}
                  name="operation"
                  value="approve"
                >
                  Valider 24 h
                </button>
              </>
            ) : (
              <button className={button} name="operation" value="stop">
                Retirer
              </button>
            )}
          </form>
        );
      })}
    </section>
  );
}
