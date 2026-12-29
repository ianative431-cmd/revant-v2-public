"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import { useLayoutEffect } from "react";
import { pageBack, recordPage } from "./pageBack";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

const AUTH_ROUTES = new Set([
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
]);

const ROOT_SECTIONS = new Set([
  "/",
  "/messages",
  "/panier",
  "/parametres",
  "/compte",
  "/wallet",
  "/compte/boutique",
  "/compte/boutique/commandes",
  "/compte/boutique/studio",
  "/compte/equipes",
  "/compte/suppression",
  "/legal/confidentialite",
  "/compte/commandes",
  "/compte/recus",
  "/compte/historique",
  "/compte/blocages",
  "/compte/boutique/produits",
  "/compte/livraisons",
  "/boutiques",
]);

function shouldShowBackButton(pathname: string): boolean {
  if (pathname.startsWith("/admin") || pathname.startsWith("/api") || pathname.startsWith("/auth/")) {
    return false;
  }

  if (
    AUTH_ROUTES.has(pathname) ||
    ["/categories", "/compte/notifications", "/boutiques/creer", "/messages/revant"].includes(pathname) ||
    pathname.startsWith("/commande/") ||
    pathname.startsWith("/compte/commandes/") ||
    pathname.startsWith("/compte/boutique/produits") ||
    pathname.startsWith("/parametres/")
  )
    return false;
  if (pathname.startsWith("/categories/")) return true;
  if (pathname.startsWith("/produit/") || pathname.startsWith("/shop/")) return true;
  if (ROOT_SECTIONS.has(pathname)) return false;

  return pathname.split("/").filter(Boolean).length > 1;
}

function getFallbackPath(pathname: string): string {
  if (AUTH_ROUTES.has(pathname)) return "/";
  if (pathname === "/categories") return "/";
  if (pathname.startsWith("/categories/")) return "/categories";
  if (pathname.startsWith("/produit/")) return "/categories";
  if (pathname.startsWith("/shop/")) return "/boutiques";
  if (pathname.startsWith("/messages/")) return "/messages";
  if (pathname.startsWith("/compte/")) return "/compte";
  if (pathname.startsWith("/parametres/")) return "/parametres";
  if (pathname.startsWith("/wallet/")) return "/wallet";
  if (pathname.startsWith("/panier/") || pathname.startsWith("/commande/")) return "/panier";
  if (pathname.startsWith("/boutiques/")) return "/boutiques";

  const segments = pathname.split("/").filter(Boolean);
  return segments.length > 1 ? `/${segments.slice(0, -1).join("/")}` : "/";
}

export default function FloatingBackButton() {
  const { t } = useRegion();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const current = pathname + (search ? "?" + search : "");
  const router = useRouter();
  useLayoutEffect(() => recordPage(pathname), [pathname, current]);

  if (!pathname || !shouldShowBackButton(pathname)) return null;

  function handleBack() {
    pageBack(() => router.replace(getFallbackPath(pathname)));
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label={t("Retour à la page précédente")}
      title={t("Retour")}
      className="absolute left-3 top-[calc(env(safe-area-inset-top,0px)+76px)] z-[45] flex h-11 w-11 items-center justify-center rounded-full border border-brand-border/80 text-brand-text shadow-[0_4px_18px_rgba(0,0,0,.12)] backdrop-blur-xl transition hover:-translate-x-0.5 hover:border-brand-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent"
      style={{
        ...(pathname.startsWith("/produit/") || pathname === "/revant-maitre/activation" ||
          pathname === "/super-admin-connexion/activation"
          ? { top: "calc(env(safe-area-inset-top, 0px) + 18px)" }
          : {}),
        backgroundColor: "color-mix(in srgb, var(--brand-surface) 84%, transparent)",
      }}
    >
      <ArrowLeft size={19} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}
