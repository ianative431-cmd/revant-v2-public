import { isDecoy, recordSignal } from "@/server/security/signals";
import { accessState } from "@/server/security/gate";
import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { resolveDeploymentMode, shouldBlockDeploymentPath } from "@/server/deployment-surface.mjs";

function maintenance(stopped: boolean) {
  return new NextResponse("Revant est temporairement indisponible. Merci de réessayer plus tard.", {
    status: 503,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      "Retry-After": "60",
      "X-Robots-Tag": "noindex",
      ...(stopped ? { "X-Revant-Maintenance": "active" } : {}),
    },
  });
}

/**
 * Refreshes the Supabase session and creates a strict CSP with a per-request nonce.
 * Deployment mode is checked before any Admin route or Server Action is served.
 */
export async function proxy(request: NextRequest) {
  const deploymentMode = resolveDeploymentMode(process.env.REVANT_DEPLOYMENT_MODE, process.env.NODE_ENV);
  if (shouldBlockDeploymentPath(deploymentMode, request.nextUrl.pathname)) {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
    });
  }

  const state = await accessState();
  if (state !== "open") return maintenance(state === "stopped");

  if (request.nextUrl.pathname === "/legal/disponibilite" && request.method === "HEAD") {
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }

  if (isDecoy(request.nextUrl.pathname)) {
    await recordSignal("decoy");
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const nonce = Buffer.from(randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  let supabaseHostname: string | undefined;
  try {
    supabaseHostname = new URL(supabaseUrl ?? "").hostname;
  } catch {
    supabaseHostname = undefined;
  }
  const supabaseOrigin = supabaseHostname ? `https://${supabaseHostname}` : "";

  const cspHeader = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' https://connect.facebook.net${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${supabaseOrigin ? ` ${supabaseOrigin}` : ""} https://*.fbcdn.net https://images.unsplash.com`,
    "font-src 'self' data:",
    `connect-src 'self'${supabaseOrigin ? ` ${supabaseOrigin} wss://${supabaseHostname}` : ""} https://connect.facebook.net https://graph.facebook.com`,
    "frame-src https://www.facebook.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", cspHeader);

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", cspHeader);

  // The team sign-in page is independent of any existing session.
  if (request.method === "GET" && ["/admin-connexion", "/revant-gestion"].includes(request.nextUrl.pathname)) {
    return response;
  }

  // Admin logins issue their own cookies. Do not delay or overwrite them
  // by refreshing a previous session in the proxy.
  if (request.method === "POST" && [
    "/admin-connexion/session", "/revant-gestion/session",
    "/super-admin-connexion/session", "/revant-maitre/session",
  ].includes(request.nextUrl.pathname)) {
    return response;
  }

  // Static files and the version probe never read or refresh a session.
  if (["/sw.js", "/manifest.webmanifest", "/api/version", "/api/display-rates"].includes(request.nextUrl.pathname) ||
      request.nextUrl.pathname.startsWith("/offline/")) return response;

  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error("[supabase-proxy] Supabase URL or public key missing");
    return maintenance(false);
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        const cookieHeader = request.cookies.toString();
        if (cookieHeader) requestHeaders.set("cookie", cookieHeader);
        else requestHeaders.delete("cookie");

        response = NextResponse.next({ request: { headers: requestHeaders } });
        response.headers.set("Content-Security-Policy", cspHeader);
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      // Check the signed session, including tokens refreshed since an incident.
      const { data, error } = await supabase.rpc("revant_access_state")
        .abortSignal(AbortSignal.timeout(3500));
      if (!error && data === "expired") {
        const expired = new NextResponse("Session terminée. Recharge la page pour te reconnecter.", {
          status: 401, headers: { "Cache-Control": "private, no-store" },
        });
        for (const cookie of request.cookies.getAll()) {
          if (/^sb-.*-auth-token(\.\d+)?$/.test(cookie.name)) expired.cookies.delete(cookie.name);
        }
        return expired;
      }
      if (error || data !== "open") return maintenance(data === "stopped");
    }
  } catch {
    return maintenance(false);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static/|favicon.ico|images/|fonts/|icons/).*)",
  ],
};
