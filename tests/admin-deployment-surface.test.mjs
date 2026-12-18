import test from "node:test";
import assert from "node:assert/strict";
import { isAccessScopeAllowed, isAdminSurfacePath, resolveDeploymentMode, shouldBlockDeploymentPath } from "../src/server/deployment-surface.mjs";

test("production defaults to marketplace mode and never exposes Admin by omission", () => {
  for (const configured of [undefined, "", "   "]) {
    const mode = resolveDeploymentMode(configured, "production");
    assert.equal(mode, "marketplace");
    assert.equal(shouldBlockDeploymentPath(mode, "/admin"), true);
    assert.equal(shouldBlockDeploymentPath(mode, "/admin-connexion"), true);
    assert.equal(shouldBlockDeploymentPath(mode, "/revant-gestion"), true);
    assert.equal(shouldBlockDeploymentPath(mode, "/revant-maitre"), true);
    assert.equal(shouldBlockDeploymentPath(mode, "/"), false);
  }
});

test("local development retains the combined mode only when no mode is configured", () => {
  assert.equal(resolveDeploymentMode(undefined, "development"), "combined");
  assert.equal(resolveDeploymentMode("", "test"), "combined");
});

test("an explicit deployment mode always takes precedence", () => {
  assert.equal(resolveDeploymentMode(" admin-private ", "production"), "admin-private");
  assert.equal(resolveDeploymentMode("super-admin-private", "production"), "super-admin-private");
  assert.equal(resolveDeploymentMode("marketplace", "development"), "marketplace");
});

test("marketplace deployment hides all administrative entry points", () => {
  for (const path of ["/admin", "/admin/finance", "/admin-connexion", "/admin-connexion/mfa", "/revant-gestion", "/revant-maitre", "/admin-invitation", "/api/admin/receipts/123"]) {
    assert.equal(isAdminSurfacePath(path), true, path);
    assert.equal(shouldBlockDeploymentPath("marketplace", path), true, path);
  }
  assert.equal(shouldBlockDeploymentPath("marketplace", "/"), false);
  assert.equal(shouldBlockDeploymentPath("marketplace", "/produits"), false);
});

test("Admin deployment blocks Super Admin entry points and the marketplace", () => {
  for (const path of ["/admin", "/admin/finance", "/admin-connexion", "/revant-gestion", "/admin-invitation", "/api/admin/receipts/123", "/auth/callback", "/compte/notifications", "/images/admin-cover.webp", "/_next/static/app.js"]) {
    assert.equal(shouldBlockDeploymentPath("admin-private", path), false, path);
  }
  for (const path of ["/super-admin-connexion", "/super-admin-connexion/configurer", "/revant-maitre", "/revant-maitre/reinitialiser-cle", "/admin-connexion/reinitialiser-cle", "/revant-gestion/reinitialiser-cle", "/", "/produits", "/boutiques", "/compte", "/panier"]) {
    assert.equal(shouldBlockDeploymentPath("admin-private", path), true, path);
  }
});

test("Super Admin deployment blocks Admin login, invitations and marketplace", () => {
  for (const path of ["/admin", "/admin/securite", "/api/admin/receipts/123", "/super-admin-connexion", "/revant-maitre", "/legal", "/_next/static/app.js"]) {
    assert.equal(shouldBlockDeploymentPath("super-admin-private", path), false, path);
  }
  for (const path of ["/revant-maitre/configurer","/super-admin-connexion/initialiser","/revant-maitre/reinitialiser-cle","/auth/callback","/admin-connexion", "/revant-gestion", "/admin-invitation", "/", "/produits", "/boutiques", "/compte", "/panier"]) {
    assert.equal(shouldBlockDeploymentPath("super-admin-private", path), true, path);
  }
});

test("login scope cannot cross deployment boundaries, even when a client forges the form", () => {
  assert.equal(isAccessScopeAllowed("admin-private", "admin"), true);
  assert.equal(isAccessScopeAllowed("admin-private", "super_admin"), false);
  assert.equal(isAccessScopeAllowed("super-admin-private", "super_admin"), true);
  assert.equal(isAccessScopeAllowed("super-admin-private", "admin"), false);
  assert.equal(isAccessScopeAllowed("marketplace", "admin"), false);
  assert.equal(isAccessScopeAllowed("marketplace", "super_admin"), false);
  assert.equal(isAccessScopeAllowed("combined", "admin"), true);
  assert.equal(isAccessScopeAllowed("combined", "super_admin"), true);
});

test("unknown deployment mode fails closed", () => {
  assert.equal(shouldBlockDeploymentPath("unexpected", "/admin"), true);
  assert.equal(shouldBlockDeploymentPath("unexpected", "/"), true);
  assert.equal(isAccessScopeAllowed("unexpected", "admin"), false);
});


test("combined cannot expose administration in production", () => {
  const mode = resolveDeploymentMode("combined", "production");
  assert.equal(mode, "marketplace");
  for (const path of ["/admin", "/admin/sw.js", "/api/admin/receipts/123", "/super-admin-connexion", "/revant-maitre"]) {
    assert.equal(shouldBlockDeploymentPath(mode, path), true);
  }
  assert.equal(isAccessScopeAllowed(mode, "super_admin"), false);
  assert.equal(resolveDeploymentMode("combined", "development"), "combined");
});

test("private mode does not treat arbitrary application routes as static assets", () => {
  for (const mode of ["admin-private", "super-admin-private"]) {
    for (const path of ["/produits/export.json", "/boutiques/test.png", "/compte/test.js", "/api/products/report.json"]) {
      assert.equal(shouldBlockDeploymentPath(mode, path), true, path);
    }
    assert.equal(shouldBlockDeploymentPath(mode, "/_next/static/app.js"), false);
  }
});
