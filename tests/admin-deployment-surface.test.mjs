import test from "node:test";
import assert from "node:assert/strict";
import { isAdminSurfacePath, isPrivateAdminAllowedPath, shouldBlockDeploymentPath } from "../src/server/deployment-surface.mjs";

test("marketplace deployment hides all administrative entry points", () => {
  for (const path of ["/admin", "/admin/finance", "/admin-connexion", "/admin-connexion/mfa", "/admin-invitation", "/api/admin/receipts/123"]) {
    assert.equal(isAdminSurfacePath(path), true, path);
    assert.equal(shouldBlockDeploymentPath("marketplace", path), true, path);
  }
  assert.equal(shouldBlockDeploymentPath("marketplace", "/"), false);
  assert.equal(shouldBlockDeploymentPath("marketplace", "/produits"), false);
});

test("private admin deployment allows only admin surfaces and required shared resources", () => {
  for (const path of ["/admin", "/admin/finance", "/admin-connexion", "/admin-invitation", "/api/admin/receipts/123", "/auth/callback", "/compte/notifications", "/images/admin-cover.webp", "/_next/static/app.js"]) {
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
