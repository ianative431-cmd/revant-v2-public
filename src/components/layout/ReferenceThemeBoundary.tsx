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

  return (
    <div className={isExcluded ? "contents" : "revant-reference-theme"}>
      {children}
    </div>
  );
}
