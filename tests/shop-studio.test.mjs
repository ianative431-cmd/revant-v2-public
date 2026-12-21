import test from "node:test";
import assert from "node:assert/strict";
import { salesSummary, canFeature, shopTier } from "../src/server/studio/metrics.mjs";
import { pushReadiness } from "../src/lib/push-readiness.mjs";
const now = Date.parse("2026-12-20T12:00:00Z");
test("official tiers override legacy Pro flags", () => {
  assert.equal(shopTier(true, "simple"), "simple");
  assert.equal(shopTier(true, "certified"), "certified");
  assert.equal(shopTier(true, undefined), "pro");
  assert.equal(shopTier(false, "invalid"), "simple");
});
test("only delivered XOF lines within the window count, margin excludes unknown costs", () => {
  const row = {
    shop_id: "s",
    currency: "XOF",
    product_id: "p",
    product_name: "Sable",
    quantity: 2,
    line_total: 8000,
  };
  const order = {
    status: "delivered",
    delivered_at: new Date(now).toISOString(),
    items: [
      row,
      { ...row, currency: "EUR" },
      { ...row, shop_id: "other" },
      { ...row, product_id: "b", product_name: "Ciel", quantity: 1 },
    ],
  };
  const list = [
    order,
    { ...order, status: "disputed" },
    { ...order, delivered_at: null },
    { ...order, delivered_at: new Date(now - 31 * 86400000).toISOString() },
  ];
  assert.deepEqual(salesSummary(list, "s", [{ ...row, cost: 2000 }], now), {
    count: 1,
    units: 3,
    total: 16000,
    margin: 4000,
    covered: 2,
    best: { name: "Sable", units: 2 },
  });
  assert.equal(salesSummary(list, "s", [], now).margin, null);
});
test("boost needs active current product, review and Pro tier, stories expire too", () => {
  const post = {
    shop_id: "s",
    kind: "boost",
    product_id: "p",
    ends_at: new Date(now + 1).toISOString(),
    state: "active",
    reviewed_by: "m",
  };
  const product = { shop_id: "s", id: "p", stock_quantity: 2, status: "active", images: ["photo"] };
  const shop = { id: "s", tier: "pro" };
  assert.ok(canFeature(post, product, shop, now));
  for (const change of [
    { state: "pending" },
    { reviewed_by: null },
    { state: "stopped" },
    { ends_at: new Date(now).toISOString() },
  ])
    assert.equal(canFeature({ ...post, ...change }, product, shop, now), false);
  for (const change of [{ status: "draft" }, { stock_quantity: 0 }, { shop_id: "another" }, { images: [] }])
    assert.equal(canFeature(post, { ...product, ...change }, shop, now), false);
  shop.tier = "simple";
  assert.equal(canFeature(post, product, shop, now), false);
  assert.ok(canFeature({ ...post, kind: "story" }, product, shop, now));
});
test("self-test distinguishes missing registration from unconfigured native channel", () => {
  assert.equal(pushReadiness({ android: 0 }, true, true).ok, false);
  assert.equal(pushReadiness({ android: 1 }, false, true).ok, false);
  assert.equal(pushReadiness({ apple: 1 }, true, false).ok, false);
  assert.equal(pushReadiness({ android: 1, web: 1 }, false, false).ok, true);
  assert.equal(pushReadiness({ apple: 1 }, false, true).ok, true);
});
