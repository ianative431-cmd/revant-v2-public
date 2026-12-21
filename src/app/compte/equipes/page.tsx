import { UsersRound } from "lucide-react";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { studioDb } from "@/server/studio/db";
import { studioAction } from "@/server/studio/actions";
import { activeShops, stockOf } from "@/server/studio/access";
import AccountHeader from "@/components/account/AccountHeader";
import { Submit, ShareId } from "@/components/studio/Controls";
import { Stock, Result } from "@/components/studio/Stock";
import css from "@/components/studio/studio.module.css";
export default async function Teams({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const user = await requireUserWithLegalConsent();
  const { data, error } = await studioDb()
    .from("studio_members")
    .select("shop_id,state,invited_by")
    .eq("user_id", user.id)
    .in("state", ["accepted", "invited"]);
  if (error) throw new Error("Équipes indisponibles");
  const shops = await activeShops(data.map((m) => m.shop_id));
  return (
    <main className="desk narrow">
      <AccountHeader title="Mes équipes" />
      <div className={css.stack}>
        <section className={css.panel}>
          <h2 className={css.heading}>
            <UsersRound />
            Rejoindre une boutique
          </h2>
          <p>
            Partage cet identifiant avec le responsable. Son invitation apparaîtra ici. Une fois acceptée, tu
            pourras consulter le stock de sa boutique.
          </p>
          <ShareId id={user.id} />
        </section>
        <Result result={(await searchParams).result} />
        {!data.length && <p className={css.note}>Aucune invitation pour le moment.</p>}
        {await Promise.all(
          data.map(async (m) => {
            const shop = shops.find(
              (s) => s.id === m.shop_id && s.owner_id === m.invited_by && s.tier === "pro",
            );
            return (
              <section className={css.panel} key={m.shop_id}>
                <h2 className={css.heading}>{shop?.name ?? "Accès suspendu"}</h2>
                {shop && m.state === "accepted" && <Stock stock={await stockOf(shop.id)} />}
                <form className={css.row} action={studioAction}>
                  <input type="hidden" name="shop" value={m.shop_id} />
                  {m.state === "invited" ? (
                    <>
                      {shop && <Submit op="join">Accepter</Submit>}
                      <Submit op="decline" secondary>
                        Décliner
                      </Submit>
                    </>
                  ) : (
                    <Submit op="leave" secondary>
                      Quitter l’équipe
                    </Submit>
                  )}
                </form>
              </section>
            );
          }),
        )}
      </div>
    </main>
  );
}
