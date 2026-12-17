import { LocalTabLink } from "@/components/layout/LocalTabs";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown, ShoppingBag, UserRound } from "lucide-react";

const menuLinks = [
  { href: "/favoris", label: "Mes favoris" },
  { href: "/categories", label: "Catégories" },
  { href: "/messages", label: "Messages" },
  { href: "/compte/notifications", label: "Notifications" },
  { href: "/compte/commandes", label: "Mes commandes" },
  { href: "/wallet", label: "Portefeuille" },
  { href: "/recherche-photo", label: "Recherche par photo" },
  { href: "/vendre", label: "Vendre sur Revant" },
  { href: "/parametres", label: "Paramètres" },
  { href: "/legal", label: "Centre juridique" },
];

export default function HomeHeader({
  displayName,
  signedIn,
  avatar,
}: {
  displayName: string | null;
  signedIn: boolean;
  avatar?: string;
}) {
  return (
    <header className="market-header" aria-label="En-tête de l’accueil">
      <details className="relative min-w-0">
        <summary aria-label="Ouvrir le menu principal">
          <span className="market-avatar">
            {avatar ? (
              <Image src={avatar} width={34} height={34} alt="" unoptimized />
            ) : (
              displayName?.charAt(0).toUpperCase() || <UserRound size={19} aria-hidden />
            )}
          </span>
          <span className="truncate">{signedIn ? displayName || "Mon profil" : "Revant"}</span>
          <ChevronDown aria-hidden size={18} />
        </summary>
        <nav aria-label="Menu principal">
          <Link href={signedIn ? "/compte" : "/connexion"}>{signedIn ? "Mon profil" : "Se connecter"}</Link>
          {menuLinks
            .filter((item) => signedIn || item.href !== "/wallet")
            .map((item) => (
              <LocalTabLink
                key={item.href}
                href={item.href}
                prefetch={item.href === "/favoris" || item.href === "/parametres"}
              >
                {item.label}
              </LocalTabLink>
            ))}
        </nav>
      </details>
      <LocalTabLink href="/panier" prefetch aria-label="Ouvrir le panier">
        <ShoppingBag size={23} aria-hidden />
      </LocalTabLink>
    </header>
  );
}
