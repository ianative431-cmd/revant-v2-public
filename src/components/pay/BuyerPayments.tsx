import { termsFor } from "@/server/studio/db";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, PackageOpen, WalletCards } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTranslator } from "@/server/region";
import type { Order } from "@/types/order";
import styles from "./BuyerPayments.module.css";

type Summary = Pick<Order, "status" | "total_amount" | "subtotal" | "delivery_fee" | "currency">;

function quote(order: Summary, agreement?: string) {
  const ready =
    order.status !== "pending" &&
    (agreement === "accepted" || order.delivery_fee > 0) &&
    order.subtotal + order.delivery_fee === order.total_amount;
  return {
    amount: ready ? order.total_amount : order.subtotal,
    label: ready ? "Livraison comprise" : "Sous-total hors livraison",
    step:
      agreement === "proposed"
        ? "Vérifier les frais proposés"
        : agreement === "accepted"
          ? "À régler à la livraison"
          : order.status === "pending"
            ? "Confirmation de la boutique en attente"
            : ready
              ? "Montant enregistré"
              : "Frais de livraison à confirmer",
  };
}

export async function OrderPayment({ order, agreement }: { order: Order; agreement?: string }) {
  const { t } = await getTranslator();
  const { step } = quote(order, agreement);
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-brand-border pt-4 text-sm">
      <div>
        <h3 className="font-extrabold">Revant Pay</h3>
        <p className="mt-1 text-xs text-brand-muted">
          {t(step)} · {t("Paiement en ligne indisponible")}
        </p>
      </div>
      <Link
        href="/wallet?vue=acheteur"
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-bg px-4 text-xs font-bold"
      >
        <WalletCards size={16} aria-hidden />
        {t("Portefeuille")}
      </Link>
    </div>
  );
}

export default async function BuyerPayments({ userId }: { userId: string }) {
  const db = await createSupabaseServerClient(AbortSignal.timeout(5000));
  const { t, locale } = await getTranslator();
  const { data, error } = await db
    .from("orders")
    .select("id,order_number,status,subtotal,total_amount,delivery_fee,currency")
    .eq("buyer_id", userId)
    .in("status", ["pending", "confirmed", "processing", "ready_for_delivery", "shipped"])
    .order("created_at", { ascending: false })
    .limit(3);
  const [first, ...others] = error ? [] : (data ?? []);
  const terms = await termsFor(data?.map((row) => row.id) ?? [], { buyer: userId });
  const summary = first && quote(first, terms?.get(first.id)?.state);
  return (
    <section aria-label="Revant Pay">
      <div className={styles.cover}>
        <svg className={styles.waves} viewBox="0 0 320 200" aria-hidden="true" fill="none">
          {Array.from({ length: 18 }, (_, i) => (
            <path
              key={i}
              stroke="currentColor"
              strokeWidth=".75"
              d={`M 86 ${230 - i * 2} C 198 ${194 - i * 9}, 232 ${45 + i * 6}, 353 ${12 + i * 6}`}
            />
          ))}
        </svg>
        <div className="relative flex items-center gap-2 text-base font-bold">
          <WalletCards size={21} aria-hidden />
          Revant Pay
        </div>
        {first && summary ? (
          <Link className="relative mt-5 block" href={"/compte/commandes/" + first.id + "#paiement"}>
            <p className="text-xs opacity-85">
              {t("Commande")} {first.order_number}
            </p>
            <p className="mt-1 text-3xl font-black tracking-tight tabular-nums">
              {summary.amount.toLocaleString(locale)}{" "}
              <span className="text-base">{first.currency.trim()}</span>
            </p>
            <p className="mt-1 text-xs">{t(summary.label)}</p>
            <div className="mt-5 flex items-center justify-between gap-3 text-xs font-semibold">
              {t(summary.step)}
              <span className={styles.arrow}>
                <ArrowUpRight size={19} aria-hidden />
              </span>
            </div>
          </Link>
        ) : (
          <Link className="relative mt-6 block" href={error ? "/compte/commandes" : "/#produits"}>
            <p className="text-xl font-extrabold">
              {t(error ? "Chargement impossible" : "Aucune commande en cours")}
            </p>
            <span className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-bold">
              {t(error ? "Mes commandes" : "Découvrir les articles")} <ArrowUpRight size={17} aria-hidden />
            </span>
          </Link>
        )}
      </div>
      {others.map((row) => {
        const q = quote(row, terms?.get(row.id)?.state);
        return (
          <Link
            key={row.id}
            href={"/compte/commandes/" + row.id + "#paiement"}
            className="mt-2 flex items-center gap-3 rounded-2xl bg-brand-surface p-4"
          >
            <PackageOpen size={19} aria-hidden />
            <div className="min-w-0 flex-1 text-sm">
              <p className="break-words font-semibold">
                {row.order_number} · {q.amount.toLocaleString(locale)} {row.currency.trim()}
              </p>
              <p className="text-xs text-brand-muted">{t(q.label)}</p>
            </div>
            <ChevronRight size={16} aria-hidden />
          </Link>
        );
      })}
    </section>
  );
}
