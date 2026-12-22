import { test } from "node:test";
import assert from "node:assert/strict";
import { sameOffer } from "../src/lib/native-cart.mjs";

const p = {
  id: "a",
  shop_id: "s",
  currency: "XOF",
  status: "active",
  stock_quantity: 3,
  product_type: "clothing",
  size_stock: { S: 1, M: 3 },
  base_price: 1000,
};
const s = { product_id: "a", quantity: 1, variant_label: "S" };
const m = { ...s, quantity: 2, variant_label: "M" };
test("le panier Android revalide la sélection et le sous-total annoncé", () => {
  assert.equal(sameOffer([s, m], [p], 3000, "XOF"), true);
  for (const change of [
    { base_price: 999 },
    { currency: "EUR" },
    { status: "archived" },
    { stock_quantity: 2 },
    { size_stock: { S: 1, M: 1 } },
  ]) {
    assert.equal(sameOffer([s, m], [{ ...p, ...change }], 3000, "XOF"), false);
  }
  assert.equal(sameOffer([s], [], 1000, "XOF"), false);
  assert.equal(
    sameOffer([{ ...s, variant_label: null }], [p], 1000, "XOF"),
    false,
  );
  assert.equal(
    sameOffer(
      [s, { ...m, product_id: "b" }],
      [p, { ...p, id: "b", shop_id: "v" }],
      3000,
      "XOF",
    ),
    false,
  );
});
