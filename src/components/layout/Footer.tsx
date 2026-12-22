"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import { useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import Image from "next/image";
import Link from "next/link";
import ManageCookiesButton from "@/components/cookie-consent/ManageCookiesButton";
export default function Footer() {
  const { t } = useRegion();
  const footerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const source = new URLSearchParams(window.location.search).get("source");
    const native = Capacitor.isNativePlatform() || Boolean(window.RevantNative);
    const installed =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const appSource = source === "android-app" || source === "pwa";
    let appSession = appSource;
    try {
      if (appSource) window.sessionStorage.setItem("revant-installed-surface", "1");
      appSession = window.sessionStorage.getItem("revant-installed-surface") === "1";
    } catch {
      /* Native and standalone detection still work without storage. */
    }
    footerRef.current?.toggleAttribute("data-app-surface", native || installed || appSession);
  }, []);
  return (
    <footer
      ref={footerRef}
      className="revant-website-footer mt-auto border-t border-brand-border bg-brand-surface px-4 py-7"
    >
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center text-xs text-brand-text/70">
        <Link prefetch={false} href="/" aria-label={t("Revant — accueil")}>
          <Image
            src="/images/logo-revant-officiel-512.png?v=20261121-carton-complet"
            alt={t("Logo officiel Revant")}
            width={48}
            height={48}
            unoptimized
            className="h-11 w-11 object-contain"
          />
        </Link>
        <div className="flex flex-wrap justify-center gap-x-5 gap-y-3">
          <Link prefetch={false} href="/qr/application" className="font-semibold text-brand-accent underline">
            {t("QR code de l’application")}
          </Link>
          <Link prefetch={false} href="/legal" className="underline">
            {t("Centre juridique")}
          </Link>
          <Link prefetch={false} href="/legal/cgu" className="underline">
            {t("CGU")}
          </Link>
          <Link prefetch={false} href="/legal/confidentialite" className="underline">
            {t("Confidentialité")}
          </Link>
          <Link prefetch={false} href="/legal/cookies" className="underline">
            Cookies
          </Link>
          <Link prefetch={false} href="/legal/mentions-legales" className="underline">
            {t("Mentions légales")}
          </Link>
          <Link prefetch={false} href="/legal/remboursement-annulation" className="underline">
            {t("Remboursement")}
          </Link>
          <Link prefetch={false} href="/assistance" className="underline">
            {t("Assistance")}
          </Link>
          <Link prefetch={false} href="/suppression-compte" className="underline">
            {t("Supprimer mon compte")}
          </Link>
          <ManageCookiesButton />
          <a href="mailto:ianative431@gmail.com" className="underline">
            {t("Contact")}
          </a>
        </div>
        <p>© Revant</p>
      </div>
    </footer>
  );
}
