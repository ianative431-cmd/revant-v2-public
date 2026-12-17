"use client";

import LocalTabs from "./LocalTabs";
import ProductTransition from "@/components/products/ProductTransition";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

export default function ReferenceThemeBoundary({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const isExcluded =
    pathname === "/wallet" ||
    pathname.startsWith("/wallet/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/admin-connexion" ||
    pathname.startsWith("/admin-connexion/");
  const isReferencePage = pathname === "/" || pathname.startsWith("/produit/");

  const isMarketDesign =
    ["/", "/panier", "/favoris", "/commande/panier"].includes(pathname) ||
    (pathname.startsWith("/compte/commandes/") && pathname.endsWith("/recu"));

  if (isExcluded) return <>{children}</>;

  return (
    <div
      className="revant-reference-theme"
      data-market-design={isMarketDesign ? "true" : undefined}
      data-reference-page={isReferencePage ? "true" : undefined}
    >
      <ProductTransition>
        <LocalTabs>{children}</LocalTabs>
      </ProductTransition>
    </div>
  );
}
