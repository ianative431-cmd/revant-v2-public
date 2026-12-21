import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import "../store/check-native.mjs";

const read = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const listing = JSON.parse(read("store/listing-fr.json"));
test("Textes français pour Google Play et App Store Connect", () => {
  for (const [field, limit] of Object.entries({
    name: 30,
    appleSubtitle: 30,
    applePromotionalText: 170,
    playShortDescription: 80,
    description: 4000,
  })) {
    assert.ok(listing[field].trim() && [...listing[field]].length <= limit, field);
  }
  assert.ok(listing.appleKeywords.length > 0 && Buffer.byteLength(listing.appleKeywords) <= 100);
});
test("Les liens des fiches renvoient vers les pages publiques Revant", () => {
  for (const [key, route] of [
    ["support", "/assistance"],
    ["privacy", "/legal/confidentialite"],
    ["deletion", "/suppression-compte"],
  ]) {
    assert.equal(listing[key], "https://revant-v2-ui-premium.onrender.com" + route);
    assert.ok(read("src/app" + route.replace("/confidentialite", "/[slug]") + "/page.tsx").length);
  }
  assert.match(read("src/app/suppression-compte/page.tsx"), /\/compte\/suppression/);
  assert.match(read("src/app/compte/page.tsx"), /\/compte\/suppression/);
});
