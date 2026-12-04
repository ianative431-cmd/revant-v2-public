"use client";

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
  const isReferencePage =
    pathname === "/" ||
    pathname.startsWith("/produit/");

  if (isExcluded) return <>{children}</>;

  return (
    <div
      className="revant-reference-theme"
      data-reference-page={isReferencePage ? "true" : undefined}
    >
      {children}
    </div>
  );
}
