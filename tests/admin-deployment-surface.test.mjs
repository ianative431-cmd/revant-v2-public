import test from "node:test";
import assert from "node:assert/strict";
import { isAdminSurfacePath, isPrivateAdminAllowedPath, resolveDeploymentMode, shouldBlockDeploymentPath } from "../src/server/deployment-surface.mjs";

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

test("private admin deployment allows only admin surfaces and required shared resources", () => {
  for (const path of ["/admin", "/admin/finance", "/admin-connexion", "/revant-gestion", "/revant-maitre", "/admin-invitation", "/api/admin/receipts/123", "/auth/callback", "/compte/notifications", "/images/admin-cover.webp", "/_next/static/app.js"]) {
    assert.equal(isPrivateAdminAllowedPath(path), true, path);
    assert.equal(shouldBlockDeploymentPath("admin-private", path), false, path);
  }
  for (const path of ["/", "/produits", "/boutiques", "/compte", "/panier"]) {
    assert.equal(shouldBlockDeploymentPath("admin-private", path), true, path);
  }
});

test("unknown deployment mode fails closed", () => {
  assert.equal(shouldBlockDeploymentPath("unexpected", "/admin"), true);
  assert.equal(shouldBlockDeploymentPath("unexpected", "/"), true);
});
