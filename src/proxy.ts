import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { resolveDeploymentMode, shouldBlockDeploymentPath } from "@/server/deployment-surface.mjs";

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
    return response;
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
    await supabase.auth.getUser();
  } catch {
    console.error("[supabase-proxy] Session refresh failed");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images/|fonts/|icons/).*)",
  ],
};
