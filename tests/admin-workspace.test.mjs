import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
function load(path, imports = {}) {
  const exports = {};
  const src = readFileSync(new URL("../src/" + path + ".ts", import.meta.url), "utf8");
  const js = ts.transpileModule(src, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  runInNewContext(js, { exports, require: (key) => imports[key] });
  return exports;
}
const { profileKeys, workspacePages, DELEGABLE, PROFILES } = load("content/admin/workspace", {
  "./nav": load("content/admin/nav"),
});
const { series, daysInRange, change } = load("app/admin/analytics/series");
const pages = (...roles) => workspacePages(profileKeys(roles)).map((p) => p.href);
test("profiles combine without unlocking unrelated operational controls", () => {
  const combined = pages("finance", "communication");
  for (const path of ["messages", "finance", "paiements", "mon-equipe", "promotions", "analytics"])
    assert.ok(combined.includes("/admin/" + path));
  for (const path of ["retraits", "parametres", "securite", "commandes", "support", "equipe"])
    assert.ok(!combined.includes("/admin/" + path));
  assert.ok(!pages("communication").includes("/admin/finance"));
  assert.ok(!pages("finance").includes("/admin/messages"));
  assert.equal(profileKeys(["communication", "super_admin"]).length, 0);
  assert.equal(new Set(combined).size, combined.length);
  for (const { id } of PROFILES) assert.ok(!pages(id).includes("/admin/retraits"));
});
test("team members can always reach their landing page with a limited scope", () => {
  const keys = DELEGABLE.map(([k]) => k);
  for (const key of keys) assert.ok(workspacePages([key], "associate").some((p) => p.href === "/admin"));
  assert.ok(
    !workspacePages(keys, "associate").some((p) =>
      ["/admin/mon-equipe", "/admin/finance", "/admin/retraits", "/admin/equipe"].includes(p.href),
    ),
  );
});
test("daily aggregation includes missing days and preserves totals across year and month boundaries", () => {
  const date = new Date("2026-12-03T00:00:00Z");
  for (const n of [1, 7, 30, 90, 365, 366]) {
    const data = daysInRange(date, new Date(+date + n * 86400000), {
      "2026-12-03": { users: 5 },
      "2027-01-01": { users: 7 },
    });
    assert.equal(data.length, n);
    const grouped = series(data, "users");
    assert.equal(
      grouped.reduce((s, p) => s + p.value, 0),
      n >= 30 ? 12 : 5,
    );
    assert.equal(grouped.at(-1).end, data.at(-1).day);
  }
  assert.equal(change(0, 0), "Stable");
  assert.equal(change(4, 0), "Nouveau");
  assert.match(change(5, 10), /-50/);
});
test("referrals require Super Admin or a Communication administrator with current permissions", () => {
  const allowed = (role, roles, keys = profileKeys(roles)) =>
    workspacePages(keys, role, true, roles).some((p) => p.href === "/admin/parrainages");
  assert.ok(allowed("super_admin", []));
  assert.ok(allowed("admin", ["finance", "communication"]));
  for (const p of PROFILES) assert.equal(allowed("admin", [p.id]), p.id === "communication");
  assert.ok(!allowed("associate", ["communication"]));
  assert.ok(!allowed("admin", ["support"], profileKeys(["communication"])));
  assert.ok(!allowed("admin", ["communication"], ["marketing.manage"]));
});
