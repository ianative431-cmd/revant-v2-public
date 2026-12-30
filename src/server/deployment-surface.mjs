const ADMIN_PREFIXES = ["/verification-admin", "/admin", "/admin-connexion", "/super-admin-connexion", "/revant-gestion", "/revant-maitre", "/admin-invitation", "/api/admin"];
const ADMIN_LOGIN_PREFIXES = ["/admin-connexion", "/revant-gestion", "/admin-invitation"];
const SUPER_ADMIN_LOGIN_PREFIXES = ["/super-admin-connexion", "/revant-maitre"];
const LEGACY_SUPER_ADMIN_RECOVERY_PREFIXES = ["/admin-connexion/reinitialiser-cle", "/revant-gestion/reinitialiser-cle"];
const SHARED_PRIVATE_PREFIXES = ["/verification-admin", "/compte/notifications", "/auth/callback", "/legal", "/centre-juridique"];
const STATIC_PREFIXES = ["/_next/", "/images/", "/fonts/", "/icons/"];
const STATIC_ROOT_FILES = new Set(["/favicon.ico", "/manifest.webmanifest", "/robots.txt"]);

function matchesPrefix(pathname, prefixes) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));
}

function isStaticResource(pathname) {
  return STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) || STATIC_ROOT_FILES.has(pathname);
}

export function resolveDeploymentMode(configuredMode, nodeEnv) {
  if (typeof configuredMode !== "string" || configuredMode.trim() === "") {
    return nodeEnv === "production" ? "marketplace" : "combined";
  }
  const mode = configuredMode.trim();
  // Never allow the development-only combined surface on a production host.
  return nodeEnv === "production" && mode === "combined" ? "marketplace" : mode;
}

export function isAdminSurfacePath(pathname) {
  return matchesPrefix(pathname, ADMIN_PREFIXES);
}

export function isPrivateAdminAllowedPath(pathname) {
  return matchesPrefix(pathname, [...ADMIN_PREFIXES, ...SHARED_PRIVATE_PREFIXES]) || isStaticResource(pathname);
}

/** A deployment accepts only the login identity belonging to its own surface. */
export function isAccessScopeAllowed(mode, accessScope) {
  if (mode === "combined") return accessScope === "admin" || accessScope === "super_admin";
  if (mode === "admin-private") return accessScope === "admin";
  if (mode === "super-admin-private") return accessScope === "super_admin";
  return false;
}

function isAdminPrivateAllowedPath(pathname) {
  if (matchesPrefix(pathname, LEGACY_SUPER_ADMIN_RECOVERY_PREFIXES)) return false;
  if (matchesPrefix(pathname, ADMIN_LOGIN_PREFIXES)) return true;
  if (matchesPrefix(pathname, ["/admin", "/api/admin"])) return true;
  return matchesPrefix(pathname, SHARED_PRIVATE_PREFIXES) || isStaticResource(pathname);
}

function isSuperAdminPrivateAllowedPath(pathname) {
  if (SUPER_ADMIN_LOGIN_PREFIXES.some(prefix=>[prefix,prefix+"/session",prefix+"/activation",prefix+"/activation/google"].includes(pathname))) return true;
  if (matchesPrefix(pathname, SUPER_ADMIN_LOGIN_PREFIXES) || pathname.startsWith("/auth/")) return false;
  // The current dashboard route is shared by role, with authorization enforced server-side.
  if (matchesPrefix(pathname, ["/admin", "/api/admin"])) return true;
  return matchesPrefix(pathname, SHARED_PRIVATE_PREFIXES) || isStaticResource(pathname);
}

/** Unknown deployment modes fail closed. "combined" is for local development only. */
export function shouldBlockDeploymentPath(mode, pathname) {
  if (mode === "combined") return false;
  if (mode === "marketplace") return isAdminSurfacePath(pathname);
  if (mode === "admin-private") return !isAdminPrivateAllowedPath(pathname);
  if (mode === "super-admin-private") return !isSuperAdminPrivateAllowedPath(pathname);
  return true;
}
