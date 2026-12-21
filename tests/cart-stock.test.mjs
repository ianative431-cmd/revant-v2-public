import { stockLimit, stockProductIds } from "../src/lib/cart-stock.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
test("cart bound follows exact size, total stock and checkout ceiling", () => {
  const item = { stock_quantity: 3, product_type: "clothing", size_stock: { L: 1, M: 4, S: 0 } };
  assert.equal(stockLimit(item, "L"), 1);
  assert.equal(stockLimit(item, "M"), 3);
  for (const variant of [null, undefined, "S", "XL"]) assert.equal(stockLimit(item, variant), 0);
  assert.equal(stockLimit({ stock_quantity: 101 }), 99);
  assert.equal(stockLimit({ stock_quantity: 1 }), 1);
  assert.equal(stockLimit(null), 0);
});

test("refresh skips stale product references and looks up each product only once", () => {
  const id = "0168b172-52f5-491e-8204-000000000001";
  assert.deepEqual(stockProductIds([{ id: "ancien" }, { id, variantLabel: "M" }, { id, variantLabel: "L" }]), [id]);
  assert.deepEqual(stockProductIds([{ id: "" }]), []);
});
