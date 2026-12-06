import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_RESOURCES, safeResourceUrl, parseResources } from "../src/app/admin/ressources/resources.mjs";
test("resource links are safe HTTPS links", () => {
  for (const r of DEFAULT_RESOURCES) assert.ok(safeResourceUrl(r.url));
  for (const url of ["javascript:alert(1)", "http://example.com", "https://user:pass@example.com", "https://example.com/?token=x", "https://example.com/#secret", "not-a-url"]) assert.equal(safeResourceUrl(url), null);
});
test("stored custom links are validated and empty lists persist", () => {
  assert.deepEqual(parseResources("[]"), []);
  assert.deepEqual(parseResources("{broken"), DEFAULT_RESOURCES);
  assert.deepEqual(parseResources(JSON.stringify([{...DEFAULT_RESOURCES[0],url:"javascript:alert(1)"}])), []);
  assert.equal(parseResources(JSON.stringify([DEFAULT_RESOURCES[0],DEFAULT_RESOURCES[0]])).length,1);
});
test("resource page is protected by server authorization and separate Super Admin navigation", () => {
  const page = readFileSync(new URL("../src/app/admin/ressources/page.tsx", import.meta.url),"utf8");
  const sidebar = readFileSync(new URL("../src/app/admin/AdminSidebar.tsx", import.meta.url),"utf8");
  const ordinary = readFileSync(new URL("../src/content/admin/nav.ts", import.meta.url),"utf8");
  assert.match(page,/await requireSuperAdmin\(\)/);
  assert.match(sidebar,/href:"\/admin\/ressources"/);
  assert.doesNotMatch(ordinary,/\/admin\/ressources/);
});
