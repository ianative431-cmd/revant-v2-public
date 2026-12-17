"use client";

import Link from "next/link";
import PendingIndicator from "./PendingIndicator";
import { usePathname } from "next/navigation";
import { Home, MessageCircle, ShoppingCart, Settings, Wallet } from "lucide-react";

type NavIcon = React.ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;

function Item({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: NavIcon;
  active: boolean;
}) {
  // Keep only the three common, read-only destinations warm. Never prefetch a wallet or inbox.
  const warm = !active && ["/", "/panier", "/parametres"].includes(href);
  return (
    <Link
      prefetch={warm}
      href={href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`revant-nav-item group flex h-12 flex-none items-center justify-center rounded-full transition-[width,background-color,color,transform] duration-150 ease-out active:scale-95 touch-manipulation motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent ${active ? "is-active min-w-[104px] gap-2 bg-[var(--brand-text)] px-3 text-[var(--brand-bg)]" : "w-12 text-[var(--brand-muted)] hover:text-[var(--brand-text)]"}`}
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full">
        <Icon size={20} strokeWidth={active ? 2 : 1.7} aria-hidden />
      </span>
      {active && (
        <span className="revant-nav-label whitespace-nowrap text-[13px] font-semibold">{label}</span>
      )}
      <PendingIndicator />
    </Link>
  );
}

export default function BottomNavClient({ showWallet }: { showWallet: boolean }) {
  const selected = usePathname();
  return (
    <nav
      aria-label="Navigation principale"
      className="revant-bottom-nav fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+10px)] z-50 mx-auto flex min-h-[64px] w-[calc(100%-32px)] max-w-[560px] items-center justify-between gap-0.5 rounded-full border border-brand-border bg-brand-surface px-2 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.28)]"
    >
      <Item href="/" label="Accueil" active={selected === "/"} icon={Home} />
      <Item
        href="/messages"
        label="Message"
        active={selected === "/messages" || selected.startsWith("/messages/")}
        icon={MessageCircle}
      />
      <Item href="/panier" label="Panier" active={selected === "/panier"} icon={ShoppingCart} />
      {showWallet && (
        <Item
          href="/wallet"
          label="Wallet"
          active={selected === "/wallet" || selected.startsWith("/wallet/")}
          icon={Wallet}
        />
      )}
      <Item
        href="/parametres"
        label="Paramètres"
        active={selected === "/parametres" || selected.startsWith("/parametres/")}
        icon={Settings}
      />
    </nav>
  );
}
