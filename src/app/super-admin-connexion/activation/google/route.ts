import { createHash } from "node:crypto";
import { loadOwner, ownerLimit, ownerSurface } from "@/server/auth/owner";
import { setEnrollmentCookie, consumeVerifier } from "@/server/auth/owner-google";

const home = "/revant-maitre/activation";
const failure = home + "?google=failed";
function go(location: string) {
  return new Response(null, {
    status: 303,
    headers: { Location: location, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}

export async function GET(request: Request) {
  try {
    if (!ownerSurface()) return new Response(null, { status: 404 });
    const params = new URL(request.url).searchParams;
    const start = params.get("start") === "1";
    if (!(await ownerLimit(start ? "google-start" : "google-return"))) return go(home + "?google=limit");
    const owner = await loadOwner();
    if (!owner || owner.version !== undefined) return go("/revant-maitre");
    if (!owner.googleId) return go(failure);
    const origin = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    if (start) {
      const verifier = await setEnrollmentCookie(owner, "start");
      const url = new URL("/auth/v1/authorize", origin);
      url.search = new URLSearchParams({
        provider: "google",
        prompt: "select_account",
        scopes: "openid email profile",
        redirect_to:
          "https://revant-v2-ui-premium.onrender.com/auth/callback?next=" +
          encodeURIComponent(home + "/google"),
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "s256",
      }).toString();
      return go(url.href);
    }
    const code = params.get("code");
    const verifier = await consumeVerifier(owner);
    if (!verifier || !code || !/^[a-zA-Z0-9_-]{20,256}$/.test(code)) return go(failure);
    const apikey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.SUPABASE_ANON_KEY!;
    const exchange = await fetch(new URL("/auth/v1/token?grant_type=pkce", origin), {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: { apikey, "Content-Type": "application/json" },
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
      signal: AbortSignal.timeout(15000),
    });
    if (!exchange.ok) return go(failure);
    const session = await exchange.json();
    // Never install the OAuth session in the browser. Only a fresh, matching Google identity can enroll.
    if (
      session.user?.id !== owner.uid ||
      !session.provider_token ||
      session.user.app_metadata?.revant_owner !== undefined
    )
      return go(failure);
    const result = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: "Bearer " + session.provider_token },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!result.ok) return go(failure);
    const google = await result.json();
    if (google.email_verified !== true || google.sub !== owner.googleId) return go(failure);
    await setEnrollmentCookie(owner, "verified");
    return go(home);
  } catch {
    return go(failure);
  }
}
