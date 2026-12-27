import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ALLOWED_DESTINATIONS = new Set([
  "/compte", "/compte/notifications", "/compte/suppression", "/compte/boutique", "/reinitialiser-mot-de-passe",
  "/admin-connexion/initialiser", "/admin-connexion/recuperer-cle",
]);

// Keep the browser on its original public origin behind Render's reverse proxy.
// request.url can contain the internal bind address 0.0.0.0:10000.
function redirectNoStore(path: string) {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: path, "Cache-Control": "private, no-store" },
  });
}

function authErrorPath(reason: string, code?: string) {
  const params = new URLSearchParams({ flow: "seller", reason });
  if (code) params.set("code", code);
  return `/auth/erreur?${params.toString()}`;
}

export async function GET(request: Request) {
  if(process.env.REVANT_DEPLOYMENT_MODE==="admin-private")return redirectNoStore("/admin-connexion");
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nativeFlow = requestUrl.searchParams.get("native") === "1";
  const requestedNext = requestUrl.searchParams.get("next") ?? "/compte";
  // The handset keeps the PKCE verifier. Never include tokens or a user-controlled destination.
  if (!nativeFlow && requestedNext === "/mobile-chat") {
    const target = new URL("ne.revant.marketplace.mobile.local://auth/callback");
    if (code && /^[a-zA-Z0-9_-]{20,256}$/.test(code)) target.searchParams.set("code",code);
    else target.searchParams.set("error","login");
    const response = redirectNoStore(target.toString());
    response.headers.set("Referrer-Policy","no-referrer");
    return response;
  }
  // Only forward the short-lived PKCE code to the fixed private origin.
  // The verifier never leaves the private host.
  if(!nativeFlow && requestedNext==="/revant-maitre/activation/google"){
    const target=new URL("https://revant-super-admin-private.onrender.com/revant-maitre/activation/google");
    if(code && /^[a-zA-Z0-9_-]{20,256}$/.test(code))target.searchParams.set("code",code);
    const response=redirectNoStore(target.toString());
    response.headers.set("Referrer-Policy","no-referrer");
    return response;
  }
  const next = ALLOWED_DESTINATIONS.has(requestedNext) ? requestedNext : "/compte";
  const supabase = await createSupabaseServerClient();

  if (!nativeFlow) {
    if (!code) {
      return redirectNoStore(authErrorPath("callback"));
    }
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) {
      console.error("[auth-callback] exchangeCodeForSession failed", {
        code: exchangeError.code, status: exchangeError.status, message: exchangeError.message,
      });
      return redirectNoStore(authErrorPath("exchange", exchangeError.code));
    }
  }

  if (nativeFlow) {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      console.error("[auth-callback] session missing after OAuth exchange", userError?.message);
      await supabase.auth.signOut();
      return redirectNoStore(authErrorPath("session"));
    }
  }
  return redirectNoStore(next);
}
