import Link from "next/link";
import { Bell, ShoppingBag, User } from "lucide-react";
import CartDot from "@/components/home/CartDot";

const menuLinks = [
  { href: "/compte/notifications", label: "Notifications" },
  { href: "/compte/commandes", label: "Mes commandes" },
  { href: "/recherche-photo", label: "Recherche par photo" },
  { href: "/boutiques/creer", label: "Vendre sur Revant" },
  { href: "/parametres", label: "Paramètres" },
  { href: "/legal", label: "Centre juridique" },
];

/**
 * En-tête de l'accueil (maquette de référence) : avatar + message de bienvenue,
 * cloche de notifications, panier. L'avatar ouvre le menu rapide qui reprend
 * les liens de l'ancien menu principal.
 */
export default function HomeHeader({
  displayName,
  signedIn,
  unreadCount,
}: {
  displayName: string | null;
  signedIn: boolean;
  unreadCount: number;
}) {
  const initial = displayName?.charAt(0).toUpperCase() ?? null;

  return (
    <header
      className="relative z-[70] flex items-center justify-between gap-3 px-5 pb-1"
      style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 16px)" }}
      aria-label="En-tête de l’accueil"
    >
      <details className="relative min-w-0">
        <summary
          aria-label="Ouvrir le menu principal"
          className="flex cursor-pointer list-none items-center gap-3 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-text)] [&::-webkit-details-marker]:hidden"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--brand-text)] text-sm font-bold text-[var(--brand-bg)]">
            {initial ?? <User size={20} aria-hidden="true" />}
          </span>
          <span className="min-w-0 text-left leading-tight">
            <span className="block truncate text-[11px] text-[var(--brand-muted)]">
              {signedIn ? "Bon retour," : "Bienvenue sur"}
            </span>
            <span className="block truncate text-[15px] font-bold">
              {signedIn ? (displayName ?? "sur Revant") : "Revant"}
            </span>
          </span>
        </summary>
        <nav
          aria-label="Menu principal"
          className="absolute left-0 top-14 z-[90] w-64 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-2 text-sm shadow-2xl"
        >
          {menuLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-xl px-3 py-3 font-medium hover:bg-[var(--brand-surface-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-text)]"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </details>

      <div className="flex shrink-0 items-center gap-2.5">
        <Link
          href={signedIn ? "/compte/notifications" : "/connexion"}
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} non lues` : "Notifications"}
          className="relative flex h-11 w-11 items-center justify-center rounded-full bg-[var(--brand-text)] text-[var(--brand-bg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)]"
        >
          <Bell size={20} strokeWidth={1.8} aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white ring-2 ring-[var(--brand-bg)]">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Link>
        <Link
          href="/panier"
          aria-label="Panier"
          className="relative flex h-11 w-11 items-center justify-center rounded-full bg-[var(--brand-surface)] text-[var(--brand-text)] shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)]"
        >
          <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />
          <CartDot />
        </Link>
      </div>
    </header>
  );
}
