import { stockLimit } from "../src/lib/cart-stock.mjs";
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
