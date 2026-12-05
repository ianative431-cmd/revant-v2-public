const ADMIN_PREFIXES = ["/admin", "/admin-connexion", "/super-admin-connexion", "/revant-gestion", "/revant-maitre", "/admin-invitation", "/api/admin"];
const PRIVATE_ADMIN_PREFIXES = [...ADMIN_PREFIXES, "/compte/notifications", "/auth/callback", "/legal", "/centre-juridique"];
const STATIC_PREFIXES = ["/_next/", "/images/", "/fonts/", "/icons/"];
const STATIC_FILE = /\.(?:css|js|mjs|map|woff2?|ttf|otf|ico|svg|png|jpe?g|gif|webp|avif|json|webmanifest)$/i;

function matchesPrefix(pathname, prefixes) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));
}

export function resolveDeploymentMode(configuredMode, nodeEnv) {
  if (typeof configuredMode !== "string" || configuredMode.trim() === "") {
    return nodeEnv === "production" ? "marketplace" : "combined";
  }
  return configuredMode.trim();
}

export function isAdminSurfacePath(pathname) {
  return matchesPrefix(pathname, ADMIN_PREFIXES);
}

export function isPrivateAdminAllowedPath(pathname) {
  if (matchesPrefix(pathname, PRIVATE_ADMIN_PREFIXES)) return true;
  if (STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return true;
  return STATIC_FILE.test(pathname);
}

/** Unknown deployment modes fail closed. "combined" is for local development only. */
export function shouldBlockDeploymentPath(mode, pathname) {
  if (mode === "combined") return false;
  if (mode === "marketplace") return isAdminSurfacePath(pathname);
  if (mode === "admin-private") return !isPrivateAdminAllowedPath(pathname);
  return true;
}
