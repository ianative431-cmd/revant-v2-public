"use client";

import { useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import Image from "next/image";
import Link from "next/link";
import ManageCookiesButton from "@/components/cookie-consent/ManageCookiesButton";
export default function Footer() {
  const footerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const source = new URLSearchParams(window.location.search).get("source");
    const native = Capacitor.isNativePlatform() || Boolean(window.RevantNative);
    const installed = window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const appSource = source === "android-app" || source === "pwa";
    let appSession = appSource;
    try {
      if (appSource) window.sessionStorage.setItem("revant-installed-surface", "1");
      appSession = window.sessionStorage.getItem("revant-installed-surface") === "1";
    } catch { /* Native and standalone detection still work without storage. */ }
    footerRef.current?.toggleAttribute("data-app-surface", native || installed || appSession);
  }, []);
  return <footer ref={footerRef} className="revant-website-footer mt-auto border-t border-brand-border bg-brand-surface px-4 py-7"><div className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center text-xs text-brand-text/70"><Link href="/" aria-label="Revant — accueil"><Image src="/images/logo-revant-officiel-512.png?v=20261121-carton-complet" alt="Logo officiel Revant" width={48} height={48} unoptimized className="h-11 w-11 object-contain" /></Link><div className="flex flex-wrap justify-center gap-x-5 gap-y-3"><Link href="/qr/application" className="font-semibold text-brand-accent underline">QR code de l’application</Link><Link href="/legal" className="underline">Centre juridique</Link><Link href="/legal/cgu" className="underline">CGU</Link><Link href="/legal/confidentialite" className="underline">Confidentialité</Link><Link href="/legal/cookies" className="underline">Cookies</Link><Link href="/legal/mentions-legales" className="underline">Mentions légales</Link><Link href="/legal/remboursement-annulation" className="underline">Remboursement</Link><ManageCookiesButton /><a href="mailto:ianative431@gmail.com" className="underline">Contact</a></div><p>© Revant</p></div></footer>;
}