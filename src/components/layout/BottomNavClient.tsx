"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

import { House, LayoutGrid, ShoppingBag, Bookmark, UserRound } from "lucide-react";

function NavigationFeedback() {
  const { pending } = useLinkStatus();
  return pending ? <span className="market-nav-pending" aria-hidden /> : null;
}

export default function BottomNavClient({ signedIn }: { signedIn: boolean }) {
  const selected = usePathname();
  const tabs = [
    { href: "/", label: "Accueil", icon: House },
    { href: "/categories", label: "Catégories", icon: LayoutGrid },
    { href: "/panier", label: "Panier", icon: ShoppingBag },
    { href: "/favoris", label: "Favoris", icon: Bookmark },
    { href: signedIn ? "/compte" : "/parametres", label: "Profil", icon: UserRound },
  ];
  return (
    <nav aria-label="Navigation principale" className="market-nav">
      {tabs.map(({ href, label, icon: Icon }) => {
        const active =
          selected === href ||
          (href !== "/" && selected.startsWith(href + "/")) ||
          (label === "Profil" && /^\/(compte|parametres|messages|wallet)(\/|$)/.test(selected));
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} aria-label={label}>
            <Icon size={22} strokeWidth={1.75} fill={active ? "currentColor" : "none"} aria-hidden />
            {active && <span>{label}</span>}
            <NavigationFeedback />
          </Link>
        );
      })}
    </nav>
  );
}
