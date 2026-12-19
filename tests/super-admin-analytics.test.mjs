import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261130180000_admin_analytics_snapshot.sql", import.meta.url), "utf8");
const page = readFileSync(new URL("../src/app/admin/analytics/page.tsx", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/app/admin/analytics/AnalyticsDashboard.tsx", import.meta.url), "utf8");
const theme = readFileSync(new URL("../src/app/super-admin-theme.css", import.meta.url), "utf8");

test("analytics RPC checks the current user's permission and bounds the requested period", () => {
  assert.match(migration, /current_user_has_permission\('users\.view'\)/);
  assert.ok(migration.includes("public.has_role('super_admin'::public.user_role)"));
  assert.match(migration, /p_to <= p_from/);
  assert.match(migration, /interval '366 days'/);
  assert.match(migration, /revoke all on function public\.admin_analytics_snapshot/);
  assert.match(migration, /grant execute on function public\.admin_analytics_snapshot.*authenticated/);
});

test("analytics aggregates paid payments by currency instead of adding unlike currencies", () => {
  assert.match(migration, /group by trim\(currency\)/);
  assert.match(migration, /status::text = 'paid'/);
  assert.match(dashboard, /ventilés par devise/);
});

test("analytics interface has date filters, global search, operational and geography views", () => {
  assert.match(page, /admin_analytics_snapshot/);
  assert.match(dashboard, /name="range"/);
  assert.match(dashboard, /Rechercher un produit, une boutique, une catégorie, un pays, une ville/);
  assert.match(dashboard, /operations/);
  assert.match(dashboard, /geography/);
  assert.match(dashboard, /methodology/);
  assert.match(dashboard, /Définition des indicateurs/);
  assert.match(dashboard, /Exporter CSV/);
  assert.match(dashboard, /new Blob/);
});

test("traffic and conversion are not fabricated without tracked events", () => {
  assert.match(dashboard, /Non mesuré actuellement/);
  assert.match(dashboard, /Aucun taux de conversion n’est donc pas affiché|Aucun taux de conversion n’est donc affiché/);
});

test("non-Super-Admin roles use a separate permission-scoped aggregate", () => {
  assert.match(page, /role !== "super_admin"/);
  const workspace = readFileSync(new URL("../src/app/admin/analytics/Workspace.tsx", import.meta.url), "utf8");
  assert.ok(page.indexOf('return <Workspace') < page.indexOf('rpc("admin_analytics_snapshot"'));
  assert.match(workspace, /await requireAdmin\(\)/);
  assert.match(workspace, /workspace_activity/);
  assert.match(workspace, /p_keys: keys/);
  assert.doesNotMatch(workspace, /admin_analytics_snapshot|from\("profiles"\)/);
});

test("Super Admin supports a separately persisted light and dark appearance", () => {
  assert.match(theme, /data-super-admin-mode="light"/);
  assert.match(theme, /--sa-accent: #38BDF8/);
  assert.match(theme, /--sa-accent: #0369A1/);
});
