import BuyerPayments from "@/components/pay/BuyerPayments";
import { getTranslator } from "@/server/region";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Bell, ChevronLeft, ChevronRight, Headphones, LockKeyhole, ShoppingBag, MoreHorizontal, Truck, ReceiptText, ShieldCheck, TrendingUp } from "lucide-react";
import BottomNav from "@/components/layout/BottomNav";
import SiteHeader from "@/components/layout/SiteHeader";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { getShopByOwnerId } from "@/server/shops/shops";

type Props = { searchParams: Promise<{ vue?: string }> };
type IconType = React.ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;

const circle = "flex h-14 w-14 items-center justify-center rounded-full bg-brand-surface-soft text-brand-text";

function Segment({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return <Link href={href} aria-current={active ? "page" : undefined}
    className={`flex-1 rounded-full px-4 py-2.5 text-center text-xs font-bold transition ${active ? "bg-brand-text text-brand-bg" : "text-brand-muted hover:text-brand-text"}`}>{children}</Link>;
}

function Action({ label, icon: Icon, href, soon }: { label: string; icon: IconType; href?: string; soon?: boolean }) {
  const inner = (
    <>
      <span className={`${circle} ${href ? "transition group-active:scale-95" : "opacity-45"}`}><Icon size={22} strokeWidth={1.8} aria-hidden /></span>
      <span className="mt-2 text-xs font-medium text-brand-muted">{label}{soon && <span className="sr-only"> (bientôt disponible)</span>}</span>
    </>
  );
  if (href) return <Link href={href} className="group flex min-w-0 flex-col items-center">{inner}</Link>;
  return <div aria-disabled="true" title="Bientôt disponible" className="flex min-w-0 flex-col items-center">{inner}</div>;
}

function ActionRow({ children }: { children: React.ReactNode }) {
  return <div className="wallet-actions grid grid-cols-4 gap-1 rounded-[28px] bg-brand-surface px-2 py-5">{children}</div>;
}

function SectionTitle({ id, children, href, hrefLabel }: { id?: string; children: React.ReactNode; href?: string; hrefLabel?: string }) {
  return (
    <div className="flex items-center justify-between px-1">
      <h2 id={id} className="text-sm font-semibold">{children}</h2>
      {href && <Link href={href} className="inline-flex items-center gap-1 rounded-full bg-brand-surface px-4 py-2 text-xs font-semibold transition hover:bg-brand-surface-soft">{hrefLabel}<ChevronRight size={13} aria-hidden /></Link>}
    </div>
  );
}

function Row({ icon: Icon, title, detail }: { icon: IconType; title: string; detail: string }) {
  return (
    <div className="flex items-center gap-3 rounded-[22px] bg-brand-surface p-3.5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-surface-soft text-brand-text"><Icon size={19} strokeWidth={1.8} aria-hidden /></span>
      <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-semibold">{title}</p><p className="truncate text-xs text-brand-muted">{detail}</p></div>
      <div className="text-right"><p className="text-base font-black">—</p><p className="text-[11px] text-brand-muted">FCFA</p></div>
    </div>
  );
}

function Notice({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-[22px] bg-brand-surface p-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-surface-soft text-brand-text"><ShieldCheck size={18} strokeWidth={1.8} aria-hidden /></span>
      <div>{title && <p className="text-xs font-bold">{title}</p>}<p className={`${title ? "mt-1 " : ""}text-xs leading-relaxed text-brand-muted`}>{children}</p></div>
    </div>
  );
}

async function BuyerWallet({ userId }: { userId: string }) {
  const { t } = await getTranslator();
  return (
    <div className="space-y-5">
      <BuyerPayments userId={userId} />
      <ActionRow>
        <Action label={t("Achats")} icon={ShoppingBag} href="/compte/commandes" />
        <Action label={t("Reçus")} icon={ReceiptText} href="/compte/recus" />
        <Action label={t("Livraison")} icon={Truck} href="/compte/livraisons?vue=achats" />
        <Action label={t("Aide")} icon={Headphones} href="/compte/support" />
      </ActionRow>
      <Notice title={t("Paiement en ligne indisponible")}>
        {t("Tu peux consulter tes commandes et tes reçus. L’ajout de cartes et les débits en ligne sont désactivés.")}
      </Notice>
    </div>
  );
}

function SellerWallet({ shopName }: { shopName: string }) {
  const balances: { label: string; detail: string; icon: IconType }[] = [
    { label: "Disponible", detail: "Retirable après validation", icon: ArrowUpRight },
    { label: "En attente", detail: "Commandes en cours", icon: ArrowDownLeft },
    { label: "Bloqué", detail: "Vérification ou litige", icon: LockKeyhole },
  ];
  return (
    <section aria-labelledby="seller-wallet-title" className="space-y-5">
      <div className="wallet-panel rounded-[28px] bg-brand-surface p-6 text-center">
        <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-brand-muted">REVANT · ESPACE VENDEUR</p>
        <h2 id="seller-wallet-title" className="mt-3 text-sm text-brand-muted">Solde total · Wallet vendeur</h2>
        <p className="mt-2 text-[44px] font-black leading-none tracking-tight">—<span className="ml-1.5 text-xl font-bold text-brand-muted">FCFA</span></p>
        <p className="mt-4 text-xs font-medium text-brand-muted">{shopName}</p>
        <p className="mx-auto mt-3 inline-flex max-w-full items-center gap-2 rounded-full bg-brand-surface-soft px-3 py-1.5 text-[11px] text-brand-muted"><span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />Solde indisponible pour le moment</p>
      </div>

      <ActionRow>
        <Action label="Retirer" icon={ArrowUpRight} soon />
        <Action label="Mes reçus" icon={ReceiptText} href="/compte/recus" />
        <Action label="Stats" icon={TrendingUp} soon />
        <Action label="Plus" icon={MoreHorizontal} href="/compte" />
      </ActionRow>

      <SectionTitle>Détail du solde</SectionTitle>
      <div className="space-y-3">{balances.map(({ label, detail, icon }) => <Row key={label} icon={icon} title={label} detail={detail} />)}</div>

      <SectionTitle href="/compte/recus" hrefLabel="Voir tout">Transactions</SectionTitle>
      <Notice>Les statistiques seront affichées après activation du journal financier. Aucun montant estimatif ne sera présenté comme un revenu réel.</Notice>
      <Notice>Les retraits ne sont pas encore disponibles. Tu peux consulter tes reçus dès maintenant.</Notice>
    </section>
  );
}

export default async function WalletPage({ searchParams }: Props) {
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const shop = await getShopByOwnerId(supabase, user.id);
  const isSeller = Boolean(shop);
  const params = await searchParams;
  const view = isSeller && params.vue === "acheteur" ? "acheteur" : isSeller ? "vendeur" : "acheteur";
  return (
    <div className="revant-wallet-page min-h-screen bg-brand-bg pb-32 text-brand-text">
      <SiteHeader/>
      <main className="revant-wallet-v2 mx-auto w-full max-w-md space-y-5 px-4 py-6 sm:py-8">
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/compte" aria-label="Retour à mon compte" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-surface transition hover:bg-brand-surface-soft"><ChevronLeft size={20} aria-hidden /></Link>
            <div className="min-w-0"><h1 className="text-base font-semibold leading-tight">Portefeuille</h1><p className="truncate text-xs text-brand-muted">{view === "vendeur" ? "Revenus et transactions" : "Revant Pay"}</p></div>
          </div>
          <Link href="/compte/notifications" aria-label="Notifications" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-surface transition hover:bg-brand-surface-soft"><Bell size={19} aria-hidden /></Link>
        </header>
        {isSeller && <nav aria-label="Type de wallet" className="flex rounded-full border border-brand-border bg-brand-surface p-1"><Segment href="/wallet?vue=acheteur" active={view === "acheteur"}>Acheteur</Segment><Segment href="/wallet?vue=vendeur" active={view === "vendeur"}>Vendeur</Segment></nav>}
        {view === "vendeur" && shop ? <SellerWallet shopName={shop.name}/> : <BuyerWallet userId={user.id} />}
      </main>
      <BottomNav/>
    </div>
  );
}
