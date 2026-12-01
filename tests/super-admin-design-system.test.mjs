import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/super-admin-design-system.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/admin/layout.tsx", import.meta.url), "utf8");
const sidebar = readFileSync(new URL("../src/app/admin/AdminSidebar.tsx", import.meta.url), "utf8");

test("Super Admin design system uses the approved olive palette and supports dark appearance", () => {
  for (const token of ["#272F20", "#48513C", "#68755B", "#96A389", "#C2CBB6", "#ECEFE6"]) assert.ok(css.includes(token), `missing ${token}`);
  assert.match(css, /data-super-admin-mode="dark"/);
});

test("Super Admin retains desktop navigation and desktop-width content on narrow screens", () => {
  assert.match(css, /\.revant-admin-mobile-nav \{ display: none !important; \}/);
  assert.match(css, /\.revant-admin-sidebar \{[\s\S]*?display: flex !important/);
  assert.match(css, /width: 1280px; min-width: 1280px/);
});

test("central design system is loaded after the legacy Super Admin overrides", () => {
  assert.ok(layout.indexOf("super-admin-contrast-overrides.css") < layout.indexOf("super-admin-design-system.css"));
});

test("existing Super Admin sections remain and missing admin routes stay reachable", () => {
  for (const href of ["/admin", "/admin/analytics", "/admin/commandes", "/admin/finance", "/admin/boutiques", "/admin/produits", "/admin/categories", "/admin/avis", "/admin/signalements", "/admin/utilisateurs", "/admin/vendeurs", "/admin/messages", "/admin/demandes-suppression"]) assert.ok(sidebar.includes(href), `missing ${href}`);
});
