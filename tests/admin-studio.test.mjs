import { test } from "node:test";
import assert from "node:assert/strict";
import { palettes, paletteIndex } from "../src/app/admin/palettes.ts";
import { homeBanner } from "../src/lib/home-banner.ts";

function luminance(css) {
  const [h, s, l] = css.match(/[\d.]+/g).map(Number);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  return [0, 8, 4].reduce((sum, n, i) => {
    const k = (n + h / 30) % 12;
    const rgb = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return (
      sum + [0.2126, 0.7152, 0.0722][i] * (rgb <= 0.04045 ? rgb / 12.92 : ((rgb + 0.055) / 1.055) ** 2.4)
    );
  }, 0);
}
test("70 unique admin palettes with readable actions on both surfaces", () => {
  assert.equal(palettes.length, 70);
  assert.equal(new Set(palettes.map((p) => p.name)).size, 70);
  assert.equal(new Set(palettes.map((p) => p.vars["--studio-color"])).size, 70);
  for (const { vars, name } of palettes) {
    assert.ok(1.05 / (luminance(vars["--studio-deep"]) + 0.05) >= 4.5, name);
    assert.ok((luminance(vars["--studio-light"]) + 0.05) / 0.062 >= 4.5, name);
  }
  for (const input of ["-1", "70", "1.3", "bad"]) assert.equal(paletteIndex(input), 0);
});
test("public hero ignores unknown, external and malformed paths", () => {
  for (const value of ["https://example.org", "revant-banners/../../x.webp", {}, null, "javascript:bad"])
    assert.equal(homeBanner(value).id, "mode");
  assert.equal(homeBanner("studio").src, "/images/hero/revant-studio.webp");
});
