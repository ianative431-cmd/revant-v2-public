"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, MessageCircle, ShoppingCart, Settings, Wallet } from "lucide-react";

type NavIcon = React.ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;

function Item({ href, label, icon: Icon, active }: { href: string; label: string; icon: NavIcon; active: boolean }) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`revant-nav-item group flex h-12 flex-none items-center justify-center rounded-full transition-[width,background-color,color,transform] duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${active ? "is-active w-[104px] gap-2 bg-white px-4 text-black" : "w-12 text-white/70 hover:text-white"}`}
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full">
        <Icon size={20} strokeWidth={active ? 2 : 1.7} aria-hidden />
      </span>
      {active && <span className="revant-nav-label whitespace-nowrap text-[13px] font-semibold">{label}</span>}
    </Link>
  );
}

export default function BottomNavClient({ showWallet }: { showWallet: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigation principale" className="revant-bottom-nav fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+10px)] z-50 mx-auto flex min-h-[64px] w-[calc(100%-32px)] max-w-[560px] items-center justify-between gap-0.5 rounded-full bg-black px-2 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.28)]">
      <Item href="/" label="Accueil" active={pathname === "/"} icon={Home} />
      <Item href="/messages" label="Message" active={pathname === "/messages" || pathname.startsWith("/messages/")} icon={MessageCircle} />
      <Item href="/panier" label="Panier" active={pathname === "/panier"} icon={ShoppingCart} />
      {showWallet && <Item href="/wallet" label="Wallet" active={pathname === "/wallet" || pathname.startsWith("/wallet/")} icon={Wallet} />}
      <Item href="/parametres" label="Paramètres" active={pathname === "/parametres" || pathname.startsWith("/parametres/")} icon={Settings} />
    </nav>
  );
}
