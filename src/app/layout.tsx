import Availability from "@/components/layout/Availability";
import RegionalProvider from "@/components/region/RegionalProvider";
import { cookies } from "next/headers";
import { REGION_COOKIE, parseRegion } from "../../public/offline/region.js";
import { AndroidPushBridge } from "@/components/native/AndroidNotifications";
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import "./interaction-performance.css";
import "./revant-editorial-layouts.css";
import "./revant-editorial-extended.css";
import "./revant-editorial-experience.css";
import "./revant-reference-theme.css";
import "./super-admin-theme.css";
import "./revant-violet-wallet.css";
import "./marketplace.css";
import "./market-design.css";
import "./studio.css";
import Footer from "@/components/layout/Footer";
import TouchFeedback from "@/components/layout/TouchFeedback";
import GlobalDismissibleDetails from "@/components/layout/GlobalDismissibleDetails";
import FloatingBackButton from "@/components/layout/FloatingBackButton";
import ReferenceThemeBoundary from "@/components/layout/ReferenceThemeBoundary";
import CookieConsentBanner from "@/components/cookie-consent/CookieConsentBanner";
import { OfflineAccess } from "@/components/pwa/OfflineAccess";
import ServiceWorkerRegister from "@/components/pwa/ServiceWorkerRegister";
import NativePushRegistration from "@/components/native/NativePushRegistration";
import NativeOAuthCallbackHandler from "@/components/auth/NativeOAuthCallbackHandler";
import NexusEvents from "@/components/analytics/NexusEvents";
import { resolveDeploymentMode } from "@/server/deployment-surface.mjs";

import DisplayPreferencesBootstrap from "@/components/layout/DisplayPreferencesBootstrap";
import { getSitePalette } from "@/server/theme/site-palette";
import { getDisplayMode } from "@/server/theme/display-mode";

export const metadata: Metadata = {
  title: "Revant",
  description: "Revant — seconde vie, nouvelle valeur",
  manifest: "/manifest.webmanifest",
  applicationName: "Revant",
  appleWebApp: { capable: true, title: "Revant", statusBarStyle: "default" },
};

export async function generateViewport(): Promise<Viewport> {
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
      { media: "(prefers-color-scheme: dark)", color: "#080808" },
    ],
    colorScheme: "light dark",
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [mode, palette, jar] = await Promise.all([getDisplayMode(), getSitePalette(), cookies()]);
  const region = parseRegion(jar.get(REGION_COOKIE)?.value);
  const deployment = resolveDeploymentMode(process.env.REVANT_DEPLOYMENT_MODE, process.env.NODE_ENV);
  return (
    <html lang={region.language} className="h-full antialiased" data-theme-mode={mode} data-site-palette={palette}>
      <body className="min-h-full flex flex-col bg-brand-bg text-brand-text">
        <RegionalProvider initial={region}>
        <Availability />
        <DisplayPreferencesBootstrap />
        <TouchFeedback />
        <GlobalDismissibleDetails />
        {(deployment === "marketplace" || deployment === "combined") && <ServiceWorkerRegister />}
        {deployment === "marketplace" && <OfflineAccess />}
        <NativePushRegistration /><AndroidPushBridge />
        <NativeOAuthCallbackHandler />

        <Suspense fallback={null}><FloatingBackButton /></Suspense>
        <ReferenceThemeBoundary mode={mode} palette={palette}>
          <div className="flex-1 flex flex-col">{children}</div>
          <Footer />
        </ReferenceThemeBoundary>
        <CookieConsentBanner />
        {process.env.REVANT_NEXUS_ANALYTICS === "enabled" && deployment === "marketplace" && <NexusEvents />}
        </RegionalProvider>
      </body>
    </html>
  );
}
