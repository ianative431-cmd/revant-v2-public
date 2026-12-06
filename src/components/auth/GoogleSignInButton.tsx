"use client";

import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Props = {
  nextPath?: "/compte" | "/compte/boutique";
  variant?: "light" | "dark";
  provider?: "google" | "apple";
};

const NATIVE_CALLBACK_SCHEME = "ne.revant.marketplace://auth/callback";

/**
 * Web uses the regular HTTPS callback. Capacitor opens Google in a system
 * Custom Tab and returns to the same WebView through a registered app link,
 * so Supabase PKCE is exchanged where its verifier cookie was created.
 */
export default function GoogleSignInButton({ nextPath = "/compte", variant = "light", provider = "google" }: Props) {
  const providerName = provider === "apple" ? "Apple" : "Google";
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          provider,
          options: {
            redirectTo: callback.toString(),
            skipBrowserRedirect: true,
            ...(provider === "google" ? { queryParams: { prompt: "select_account" } } : {}),
          },
        });

        if (oauthError || !data.url) {
          await browserFinished?.remove();
          setError(`La connexion ${providerName} native n’a pas pu démarrer.`);
          setPending(false);
          return;
        }

        try {
          await Browser.open({ url: data.url });
        } catch {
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
        provider,
        options: {
          redirectTo: callback.toString(),
          ...(provider === "google" ? { queryParams: { prompt: "select_account" } } : {}),
        },
      });

      if (oauthError) {
        setError(`La connexion ${providerName} n’a pas pu démarrer. Réessaie plus tard.`);
        setPending(false);
      }
    } catch {
      setError(`Connexion ${providerName} indisponible. Réessaie plus tard.`);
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
          {provider === "apple" ? (
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M17.05 12.54c.03 3.04 2.66 4.05 2.69 4.06-.02.07-.42 1.46-1.4 2.89-.85 1.23-1.72 2.46-3.1 2.49-1.35.02-1.79-.8-3.33-.8-1.55 0-2.03.77-3.32.82-1.33.05-2.34-1.34-3.19-2.56-1.73-2.5-3.05-7.06-1.27-10.15.88-1.53 2.45-2.5 4.16-2.52 1.3-.02 2.52.88 3.32.88.79 0 2.28-1.09 3.85-.93.65.03 2.5.26 3.69 2.01-.1.06-2.2 1.29-2.18 3.81zM14.42 5.07C15.12 4.22 15.6 3.04 15.47 1.86c-1.01.04-2.23.68-2.95 1.53-.65.75-1.22 1.95-1.07 3.1 1.13.09 2.28-.57 2.97-1.42z"/></svg>
          ) : (
          <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.05 13.22l7.98 6.19C11.95 13.72 17.48 9.5 24 9.5Z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.95 46.98 31.8 46.98 24.55Z" />
            <path fill="#FBBC05" d="M10.03 28.59A14.4 14.4 0 0 1 9.25 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.47-6.19Z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.18 2.3-6.52 0-12.05-4.22-14.03-10.09l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
          </svg>)}
          {pending ? `Redirection vers ${providerName}…` : `Continuer avec ${providerName}`}
        </span>
      </button>
      {error && <p role="alert" className={variant === "dark" ? "mt-3 text-center text-xs text-red-200" : "mt-3 text-center text-xs text-red-600"}>{error}</p>}
    </div>
  );
}
