"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import Link from "next/link";
import { useTabs } from "./LocalTabs";
import { usePathname } from "next/navigation";
import { Home, MessageCircle, ShoppingCart, Settings, Wallet } from "lucide-react";

type NavIcon = React.ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;

function Item({
  href,
  label,
  icon: Icon,
  active,
  onSelect,
}: {
  href: string;
  label: string;
  icon: NavIcon;
  active: boolean;
  onSelect?: (href: string) => void;
}) {
  // Private destinations require a new server check on each visit.
  const tabs = useTabs();
  const warm = !active && href === "/";
  return (
    <Link
      data-local-panel={(tabs?.localOnly && (href === "/panier" || href === "/parametres")) || undefined}
      prefetch={warm}
      href={href}
      onNavigate={(event) => {
        if (!onSelect) return;
        event.preventDefault();
        onSelect(href);
      }}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`revant-nav-item group flex h-12 flex-none items-center justify-center rounded-full transition-[width,background-color,color,transform] duration-150 ease-out active:scale-95 touch-manipulation motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent ${active ? "is-active min-w-[104px] gap-2 bg-[var(--brand-text)] px-3 text-[var(--brand-bg)]" : "w-12 text-[var(--brand-muted)] hover:text-[var(--brand-text)]"}`}
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full">
        <Icon size={20} strokeWidth={active ? 2 : 1.7} aria-hidden />
      </span>
      {active && <span className="revant-nav-label whitespace-nowrap text-[13px] font-semibold">{label}</span>}
    </Link>
  );
}

export default function BottomNavClient({ showWallet }: { showWallet: boolean }) {
  const { t } = useRegion();
  const pathname = usePathname();
  const tabs = useTabs();
  const selected = tabs?.selected ?? pathname;
  const navigate = tabs?.navigate;
  return (
    <nav
      aria-label={t("Navigation principale")}
      aria-busy={selected !== pathname || undefined}
      className="revant-bottom-nav fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+10px)] z-50 mx-auto flex min-h-[64px] w-[calc(100%-32px)] max-w-[560px] items-center justify-between gap-0.5 rounded-full border border-brand-border bg-brand-surface px-2 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.28)]"
    >
      <Item onSelect={navigate} href="/" label={t("Accueil")} active={selected === "/"} icon={Home} />
      <Item
        onSelect={navigate}
        href="/messages"
        label={t("Message")}
        active={selected === "/messages" || selected.startsWith("/messages/")}
        icon={MessageCircle}
      />
      <Item
        onSelect={navigate}
        href="/panier"
        label={t("Panier")}
        active={selected === "/panier"}
        icon={ShoppingCart}
      />
      {showWallet && (
        <Item
          onSelect={navigate}
          href="/wallet"
          label={t("Wallet")}
          active={selected === "/wallet" || selected.startsWith("/wallet/")}
          icon={Wallet}
        />
      )}
      <Item
        onSelect={navigate}
        href="/parametres"
        label={t("Paramètres")}
        active={selected === "/parametres" || selected.startsWith("/parametres/")}
        icon={Settings}
      />
    </nav>
  );
}
