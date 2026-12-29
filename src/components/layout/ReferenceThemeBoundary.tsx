"use client";

import type { InitialTheme } from "./SettingsViews";
import LocalTabs from "./LocalTabs";
import ProductTransition from "@/components/products/ProductTransition";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

export default function ReferenceThemeBoundary({ children,mode,palette }: InitialTheme & { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const isExcluded =
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/revant-gestion" ||
    pathname.startsWith("/revant-gestion/") ||
    pathname === "/admin-connexion" ||
    pathname.startsWith("/admin-connexion/");
  const isReferencePage = pathname === "/" || pathname.startsWith("/produit/");

  const isMarketDesign =
    [
      "/",
      "/panier",
      "/favoris",
      "/commande/panier",
      "/wallet",
      "/compte",
      "/compte/boutique",
      "/compte/boutique/commandes",
      "/compte/boutique/studio",
      "/compte/equipes",
      "/compte/commandes",
      "/compte/recus",
      "/compte/boutique/produits",
      "/compte/livraisons",
    ].includes(pathname) ||
    pathname.startsWith("/compte/boutique/produits/") ||
    (pathname.startsWith("/compte/commandes/") && pathname.endsWith("/recu"));

  if (isExcluded) return <>{children}</>;

  return (
    <div
      className="revant-reference-theme"
      data-market-design={isMarketDesign ? "true" : undefined}
      data-reference-page={isReferencePage ? "true" : undefined}
    >
      <ProductTransition>
        <LocalTabs mode={mode} palette={palette}>{children}</LocalTabs>
      </ProductTransition>
    </div>
  );
}
