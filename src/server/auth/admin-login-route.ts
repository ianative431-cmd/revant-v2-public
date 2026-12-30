import { recordSignal } from "@/server/security/signals";
import "server-only";
import { isAccessScopeAllowed, resolveDeploymentMode } from "@/server/deployment-surface.mjs";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const status = { ok: 200, invalid: 401, limit: 429, unavailable: 503, timeout: 504 };

export type LoginResult = keyof typeof status;
type Login = (form: FormData, signal: AbortSignal) => Promise<LoginResult>;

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

export async function adminLoginRoute(request: Request, scope: "admin" | "super_admin", login: Login) {
  const mode = resolveDeploymentMode(process.env.REVANT_DEPLOYMENT_MODE, process.env.NODE_ENV);
  if (!isAccessScopeAllowed(mode, scope)) return new Response(null, { status: 404, headers });
  if (!sameOrigin(request)) return new Response(null, { status: 403, headers });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded") {
    return new Response(null, { status: 415, headers });
  }
  // Match the request budget of the team key editor in next.config.ts.
  const maxBodyBytes = scope === "admin" ? 9 * 1024 * 1024 : 4096;
  if (Number(request.headers.get("content-length")) > maxBodyBytes) {
    return new Response(null, { status: 413, headers });
  }

  // Finish setting the cookies before the browser requests the protected dashboard.
  const deadline = AbortSignal.any([request.signal, AbortSignal.timeout(18000)]);
  let result: LoginResult;
  let marketing = false;
  try {
    const form = await request.formData();
    deadline.throwIfAborted();
    marketing = scope === "admin" && form.has("username");
    result = await login(form, deadline);
  } catch {
    result = "unavailable";
  }
  if (deadline.aborted) result = "timeout";
  if (result === "invalid" || result === "limit") await recordSignal(result);
  if (request.headers.get("accept") === "application/json") {
    return Response.json({ result }, { status: status[result], headers: result === "limit" ? { ...headers, "Retry-After": "900" } : headers });
  }
  // Also support a normal form POST before hydration or with JavaScript disabled.
  const entry = scope === "super_admin" ? "/revant-maitre" : "/revant-gestion";
  const location = result === "ok" ? "/admin" : entry + "?etat=" + result + (marketing ? "&acces=marketing" : "");
  return new Response(null, { status: 303, headers: { ...headers, Location: location } });
}
