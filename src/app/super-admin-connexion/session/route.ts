import { ownerSurface } from "@/server/auth/owner";
import { loginOwner } from "../actions";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const status = { ok: 200, invalid: 401, limit: 429, unavailable: 503, timeout: 504 };

function sameOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!host || !origin) return false;
  // Render's internal request URL may use the bind address rather than the public origin.
  return (
    origin === "https://" + host ||
    (origin === "http://" + host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host))
  );
}

export async function POST(request: Request) {
  if (!ownerSurface()) return new Response(null, { status: 404, headers });
  if (!sameOrigin(request)) return new Response(null, { status: 403, headers });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded") {
    return new Response(null, { status: 415, headers });
  }
  if (Number(request.headers.get("content-length")) > 4096) {
    return new Response(null, { status: 413, headers });
  }

  // Finish setting the cookies before the browser requests the protected dashboard.
  const deadline = AbortSignal.any([request.signal, AbortSignal.timeout(18000)]);
  let result: keyof typeof status;
  try {
    result = await loginOwner(await request.formData(), deadline);
  } catch {
    result = "unavailable";
  }
  if (deadline.aborted) result = "timeout";
  if (request.headers.get("accept") === "application/json") {
    return Response.json({ result }, { status: status[result], headers });
  }
  // Also support a normal form POST before hydration or with JavaScript disabled.
  const location = result === "ok" ? "/admin" : "/revant-maitre?etat=" + result;
  return new Response(null, { status: 303, headers: { ...headers, Location: location } });
}
