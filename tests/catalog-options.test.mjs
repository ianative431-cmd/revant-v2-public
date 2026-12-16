import assert from "node:assert/strict";
import test from "node:test";
import { catalogOptions, catalogParams } from "../src/lib/catalog-options.mjs";

test("Les filtres du catalogue restent identiques au changement de page", () => {
  const input = new URLSearchParams("q=pull&min=0&max=25000&stock=1&tri=desc&offset=24&categorie=mode");
  const options = catalogOptions(input);
  assert.deepEqual(options, { minPrice: 0, maxPrice: 25000, priceOrder: "desc", inStockOnly: true });
  const params = catalogParams(options);
  assert.equal(params.toString(), "min=0&max=25000&tri=desc&stock=1");
  assert.deepEqual(catalogOptions(params), options);
});

test("Les paramètres vides, les prix non entiers et les tris inconnus sont ignorés", () => {
  for (const input of [
    "min=&max=&tri=",
    "min=-4&max=1.1&stock=0",
    "min=1e3&max=40000000000&tri=rating&stock=true",
  ]) {
    assert.equal(catalogParams(catalogOptions(new URLSearchParams(input))).size, 0);
  }
});

test("Un budget maximum seul ne définit pas de prix minimum", () => {
  const input = new URLSearchParams("max=0009000&tri=asc");
  assert.equal(catalogParams(catalogOptions(input)).toString(), "max=9000&tri=asc");
});
