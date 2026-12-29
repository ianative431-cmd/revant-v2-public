"use client";

import GoogleMark from "./GoogleMark";
import { useState, useSyncExternalStore } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { nativeOAuthFlow } from "@/lib/native-oauth-flow.mjs";

const subscribe = () => () => {};
const isIOSApp = () => document.documentElement.dataset.revantNative==="ios" || !!window.RevantNative || navigator.userAgent.includes("RevantIOS/");
type Props = {
  nextPath?: "/compte" | "/compte/boutique" | "/compte/suppression" | "/compte/notifications";
  variant?: "light" | "dark";
};

const NATIVE_CALLBACK_SCHEME = "ne.revant.marketplace://auth/callback";

/**
 * Web uses the regular HTTPS callback. Capacitor opens Google in a system
 * Custom Tab and returns to the same WebView through a registered app link,
 * so Supabase PKCE is exchanged where its verifier cookie was created.
 */
export default function GoogleSignInButton({ nextPath = "/compte", variant = "light" }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ios=useSyncExternalStore(subscribe,isIOSApp,()=>false);
  if(ios)return null;

  async function signIn() {
    setPending(true);
    setError(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const { Capacitor } = await import("@capacitor/core");

      if (Capacitor.isNativePlatform()) {
        const { Browser } = await import("@capacitor/browser");
        let browserFinished: { remove: () => Promise<void> } | null = null;
        browserFinished = await Browser.addListener("browserFinished", () => {
          setPending(false);
          void browserFinished?.remove();
        });

        const callback = new URL(NATIVE_CALLBACK_SCHEME);
        callback.searchParams.set("next", nextPath);

        const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: callback.toString(),
            skipBrowserRedirect: true,
            queryParams: { prompt: "select_account" },
          },
        });

        if (oauthError || !data.url) {
          await browserFinished?.remove();
          setError("La connexion Google native n'a pas pu démarrer. Vérifie l'autorisation du lien de retour dans Supabase.");
          setPending(false);
          return;
        }

        try {
          nativeOAuthFlow.begin();
          await Browser.open({ url: data.url });
        } catch {
          nativeOAuthFlow.clear();
          await browserFinished?.remove();
          setError("Le navigateur sécurisé de connexion n'est pas disponible. Mets à jour l'application Revant.");
          setPending(false);
        }
        return;
      }

      // Never derive the production OAuth return URL from an internal host header
      // (for example http://0.0.0.0:3000). Use the canonical public site origin.
      const publicSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
      const callbackOrigin = publicSiteUrl || window.location.origin;
      const callback = new URL("/auth/callback", callbackOrigin);
      callback.searchParams.set("next", nextPath);

      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callback.toString(),
          queryParams: { prompt: "select_account" },
        },
      });

      if (oauthError) {
        setError("La connexion Google n'a pas pu démarrer. Vérifie la configuration Google dans Supabase.");
        setPending(false);
      }
    } catch {
      setError("Connexion Google indisponible. Mets à jour l'application si tu utilises Revant sur Android.");
      setPending(false);
    }
  }

  const buttonClass = variant === "dark"
    ? "w-full rounded-full border border-white/20 bg-[#ffffff] px-5 py-3 text-sm font-semibold text-[#0B0B10] disabled:opacity-50"
    : "w-full rounded-full border border-black/10 bg-white px-5 py-3 text-sm font-semibold text-black shadow-sm disabled:opacity-50";

  return (
    <div>
      <button type="button" onClick={signIn} disabled={pending} className={buttonClass}>
        <span className="inline-flex items-center justify-center gap-3">
          <GoogleMark />
          {pending ? "Redirection vers Google…" : "Continuer avec Google"}
        </span>
      </button>
      {error && <p role="alert" className={variant === "dark" ? "mt-3 text-center text-xs text-red-200" : "mt-3 text-center text-xs text-red-600"}>{error}</p>}
    </div>
  );
}
