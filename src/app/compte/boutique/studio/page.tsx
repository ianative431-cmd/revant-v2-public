import { redirect } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  Layers,
  Boxes,
  UsersRound,
  Plus,
  Radio,
  ChartNoAxesCombined,
  Sparkles,
  ArrowDownToLine,
} from "lucide-react";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { getShopByOwnerId } from "@/server/shops/shops";
import { getOrdersForShop } from "@/server/orders/orders";
import { getProductsForShop } from "@/server/products/products";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { studioDb } from "@/server/studio/db";
import { studioAction } from "@/server/studio/actions";
import { activeShops, stockOf } from "@/server/studio/access";
import { salesSummary } from "@/server/studio/metrics.mjs";
import AccountHeader from "@/components/account/AccountHeader";
import { Submit } from "@/components/studio/Controls";
import { Stock, Result } from "@/components/studio/Stock";
import css from "@/components/studio/studio.module.css";
const money = (n: number) => n.toLocaleString("fr-FR") + " F";
const statuses = { pending: "En modération", active: "En ligne", stopped: "Arrêté", declined: "Refusé" };
export default async function Studio({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const user = await requireUserWithLegalConsent(),
    client = await createSupabaseServerClient();
  const own = await getShopByOwnerId(client, user.id);
  if (!own) redirect("/compte/boutique");
  const [shop] = await activeShops([own.id]);
  if (!shop || shop.owner_id !== user.id)
    return (
      <main className="desk narrow">
        <AccountHeader title="Studio" back="/compte/boutique" />
        <p>Le Studio sera disponible dès que ta boutique sera active.</p>
      </main>
    );
  const pro = shop.tier === "pro",
    insights = pro || shop.tier === "certified";
  const db = studioDb();
  const [products, orders, posts, costs, stock, members] = await Promise.all([
    getProductsForShop(client, shop.id),
    insights ? getOrdersForShop(client, shop.id) : [],
    db
      .from("studio_publications")
      .select("*")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false })
      .limit(50),
    pro ? db.from("studio_costs").select("*").eq("shop_id", shop.id) : null,
    pro ? stockOf(shop.id) : [],
    db.from("studio_members").select("user_id,state").eq("shop_id", shop.id).eq("invited_by", user.id),
  ]);
  if (posts.error || members.error || costs?.error) throw new Error("Studio indisponible");
  const names = new Map(products.map((p) => [p.id, p.name]));
  const eligible = products.filter((p) => p.status === "active" && p.images.length && p.stock_quantity > 0);
  const now = new Date().getTime(),
    stats = salesSummary(orders, shop.id, costs?.data ?? [], now);
  const hidden = <input type="hidden" name="shop" value={shop.id} />;
  return (
    <main className="desk narrow">
      <AccountHeader title="Studio" back="/compte/boutique" />
      <div className={css.stack}>
        <header className={css.hero}>
          <span className={css.pill}>
            <Sparkles size={14} />
            Boutique {pro ? "Pro" : insights ? "certifiée" : "simple"}
          </span>
          <h2>{shop.name}</h2>
          <p>
            Donne de la visibilité à tes articles{" "}
            {insights ? "et suis les résultats de ta boutique" : "avec une story de 24 heures"}.
          </p>
        </header>
        <Result result={(await searchParams).result} />
        <section className={css.panel}>
          <h2 className={css.heading}>
            <Radio />
            Publier à la une
          </h2>
          {eligible.length ? (
            <form action={studioAction} className={css.stack}>
              {hidden}
              <label>
                Article disponible
                <select required name="item">
                  {eligible.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className={css.row}>
                <Submit op="story">
                  <Plus size={17} />
                  Story · 24 h
                </Submit>
                {pro && (
                  <Submit op="boost" secondary>
                    <Sparkles size={16} />
                    Demander un Boost
                  </Submit>
                )}
              </div>
              <small>
                Jusqu’à 6 stories sur 24 h.{" "}
                {pro
                  ? "Boost pilote sans débit. 3 demandes sur 24 h, chacune visible pendant 24 h après validation par Revant."
                  : "Les Boosts sont réservés aux boutiques Pro."}
              </small>
            </form>
          ) : (
            <Link className={css.ghost} href="/compte/boutique/produits">
              Ajouter un article en stock avec photo
            </Link>
          )}
          {posts.data.length > 0 && (
            <details data-inline-section="" open>
              <summary>Publications récentes</summary>
              {posts.data.map((p) => {
                const expired = p.state === "active" && Date.parse(p.ends_at ?? "") <= now;
                return (
                  <div className={css.line} key={p.id}>
                    <div>
                      <b>{names.get(p.product_id) ?? "Article retiré"}</b>
                      <small>
                        {p.kind === "story" ? "Story" : "Boost"} · {expired ? "Terminé" : statuses[p.state]}
                        {p.state === "active" && !expired && p.ends_at
                          ? " · fin " +
                            new Date(p.ends_at).toLocaleString("fr-FR", {
                              dateStyle: "short",
                              timeStyle: "short",
                              timeZone: "Africa/Niamey",
                            }) +
                            " (Niger)"
                          : ""}
                      </small>
                    </div>
                    {!expired && ["active", "pending"].includes(p.state) && (
                      <form action={studioAction}>
                        {hidden}
                        <input type="hidden" name="item" value={p.id} />
                        <Submit op="stop" secondary>
                          Retirer
                        </Submit>
                      </form>
                    )}
                  </div>
                );
              })}
            </details>
          )}
        </section>
        {insights && (
          <section className={css.panel}>
            <h2 className={css.heading}>
              <ChartNoAxesCombined />
              Les 30 derniers jours
            </h2>
            <div className={css.tiles}>
              <div className={css.tile}>
                <small>Ventes livrées</small>
                <strong>{money(stats.total)}</strong>
              </div>
              <div className={css.tile}>
                <small>Commandes livrées</small>
                <strong>{stats.count}</strong>
              </div>
              <div className={css.tile}>
                <small>Articles livrés</small>
                <strong>{stats.units}</strong>
              </div>
              {pro && (
                <div className={css.tile}>
                  <small>Marge estimée</small>
                  <strong>{stats.margin === null ? "—" : money(stats.margin)}</strong>
                  <small>
                    {stats.covered} sur {stats.units} unités chiffrées
                  </small>
                </div>
              )}
            </div>
            {stats.best && (
              <div className={css.note}>
                Meilleure vente · {stats.best.name} × {stats.best.units}
              </div>
            )}
            <small>
              Montants en FCFA, hors livraison.{" "}
              {pro &&
                "Marge sur les articles avec coût renseigné, calculée aux coûts actuels avant frais et taxes."}
            </small>
          </section>
        )}
        {pro && (
          <section className={css.panel}>
            <h2 className={css.heading}>
              <Boxes />
              Inventaire
            </h2>
            <Stock stock={stock} />
            <a className={css.ghost} href="/compte/boutique/studio/stock">
              <ArrowDownToLine size={17} />
              Exporter le stock CSV
            </a>
            <details data-inline-section="">
              <summary>Coût et seuil par article</summary>
              {products
                .filter((p) => p.currency.trim() === "XOF")
                .map((p) => {
                  const cost = costs?.data.find((c) => c.product_id === p.id);
                  return (
                    <form className={css.stack} action={studioAction} key={p.id}>
                      {hidden}
                      <input type="hidden" name="item" value={p.id} />
                      <strong className={css.line}>{p.name}</strong>
                      <div className={css.row}>
                        <label>
                          Coût unitaire (FCFA)
                          <input
                            type="number"
                            name="cost"
                            required
                            min={0}
                            max={1000000000}
                            defaultValue={cost?.cost}
                          />
                        </label>
                        <label>
                          Seuil d’alerte
                          <input
                            type="number"
                            name="threshold"
                            required
                            min={0}
                            max={100000}
                            defaultValue={cost?.threshold ?? 3}
                          />
                        </label>
                        <Submit op="cost">Enregistrer</Submit>
                      </div>
                    </form>
                  );
                })}
            </details>
          </section>
        )}
        {(pro || members.data.length > 0) && (
          <section className={css.panel}>
            <h2 className={css.heading}>
              <UsersRound />
              Équipe stock
            </h2>
            {pro && (
              <>
                <p>
                  Accès en lecture seule aux quantités et aux seuils. Demande l’identifiant indiqué dans « Mon
                  compte → Mes équipes ».
                </p>
                <form className={css.row} action={studioAction}>
                  {hidden}
                  <label>
                    Identifiant Revant
                    <input required name="item" maxLength={36} minLength={36} />
                  </label>
                  <Submit op="invite">Inviter</Submit>
                </form>
              </>
            )}
            {members.data.map((m) => (
              <form key={m.user_id} action={studioAction} className={css.line}>
                {hidden}
                <input type="hidden" name="item" value={m.user_id} />
                <div>
                  {m.user_id.slice(0, 8)}…{m.user_id.slice(-4)}
                  <small>
                    {pro
                      ? m.state === "accepted"
                        ? "Accès actif"
                        : "Invitation en attente"
                      : "Accès suspendu"}
                  </small>
                </div>
                <Submit op="remove" secondary>
                  Retirer
                </Submit>
              </form>
            ))}
          </section>
        )}
        <div className={css.row}>
          <Link className={css.ghost} href="/compte/boutique/produits">
            <Layers size={17} />
            Mes annonces
          </Link>
          <Link className={css.ghost} href="/compte/boutique/commandes">
            <Activity size={17} />
            Commandes
          </Link>
        </div>
      </div>
    </main>
  );
}
