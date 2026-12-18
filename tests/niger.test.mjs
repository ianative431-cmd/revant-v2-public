import test from "node:test";
import assert from "node:assert/strict";
import { communes, locations, readLocation, regions, deliveryCity } from "../src/lib/niger.mjs";

test("all eight regions and 266 communes are present, including urban arrondissements", () => {
  assert.deepEqual(regions, [
    "Agadez",
    "Diffa",
    "Dosso",
    "Maradi",
    "Niamey",
    "Tahoua",
    "Tillabéri",
    "Zinder",
  ]);
  assert.deepEqual(
    [...communes.values()].map((names) => new Set(names).size),
    [15, 12, 43, 47, 5, 44, 45, 55],
  );
  for (const region of regions) {
    assert.equal(locations(region)[0], region);
    assert.equal(new Set(locations(region)).size, locations(region).length);
  }
  assert.ok(locations("Niamey").includes("Niamey V"));
  assert.ok(locations("Agadez").includes("Arlit"));
  assert.deepEqual(locations("toString"), []);
});
test("invalid stored cities cannot be reused for another region", () => {
  assert.deepEqual(readLocation("Dosso|Gaya"), { region: "Dosso", city: "Gaya" });
  assert.equal(readLocation("Maradi|Gaya").city, "");
  assert.equal(readLocation("bad|Arlit").region, "");
  assert.equal(readLocation(null).city, "");
});
test("delivery keeps the city and region together without bypassing validation", () => {
  const data = new FormData();
  data.set("city", "Tibiri");
  assert.equal(deliveryCity(data), "Tibiri");
  data.set("nigerRegion", "Dosso");
  assert.equal(deliveryCity(data), "Tibiri (Dosso)");
  data.set("nigerRegion", "Maradi");
  assert.equal(deliveryCity(data), "Tibiri (Maradi)");
  data.set("city", "  ");
  assert.equal(deliveryCity(data), "");
  data.set("city", "Maradi");
  assert.equal(deliveryCity(data), "Maradi");
});
