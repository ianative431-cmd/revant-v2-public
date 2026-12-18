"use client";
import { useRegion } from "@/components/region/RegionalProvider";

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
  { href: "/compte/livraisons?vue=achats", label: "Livraison" },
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
  const { t } = useRegion();
  return (
    <header className="market-header" aria-label={t("En-tête de l’accueil")}>
      <details className="relative min-w-0">
        <summary aria-label={t("Ouvrir le menu principal")}>
          <span className="market-avatar">
            {avatar ? (
              <Image src={avatar} width={34} height={34} alt="" unoptimized />
            ) : (
              displayName?.charAt(0).toUpperCase() || <UserRound size={19} aria-hidden />
            )}
          </span>
          <span className="truncate">{signedIn ? displayName || t("Mon profil") : "Revant"}</span>
          <ChevronDown aria-hidden size={18} />
        </summary>
        <nav aria-label={t("Menu principal")}>
          <Link href={signedIn ? "/compte" : "/connexion"}>{signedIn ? t("Mon profil") : t("Se connecter")}</Link>
          {menuLinks
            .filter((item) => signedIn || item.href !== "/wallet")
            .map((item) => (
              <LocalTabLink
                key={item.href}
                href={item.href}
                prefetch={item.href === "/favoris" || item.href === "/parametres"}
              >
                {t(item.label)}
              </LocalTabLink>
            ))}
        </nav>
      </details>
      <LocalTabLink href="/panier" prefetch aria-label={t("Ouvrir le panier")}>
        <ShoppingBag size={23} aria-hidden />
      </LocalTabLink>
    </header>
  );
}
