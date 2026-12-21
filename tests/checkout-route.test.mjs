import test from "node:test";
import assert from "node:assert/strict";
import { checkoutRoute, isCheckoutProductId } from "../src/lib/checkout-route.mjs";
import { driverNotification } from "../src/lib/delivery-notification.mjs";

test("guest checkout preserves size, quantity and product after a retry", () => {
  for (const error of ["stock", "validation", "commande", "variant", undefined]) {
    const url = new URL(checkoutRoute("demo", 2, "  XL + 1/2  ", error), "https://example.test");
    assert.equal(url.pathname, "/commande/visiteur");
    assert.equal(url.searchParams.get("variantLabel"), "XL + 1/2");
    assert.equal(url.searchParams.get("quantity"), "2");
    assert.equal(url.searchParams.get("productId"), "demo");
    assert.equal(url.searchParams.get("erreur"), error ?? null);
  }
  assert.equal(checkoutRoute("demo", NaN, " "), "/commande/visiteur?productId=demo");
});

test("driver notifications distinguish the courier from other recipients", () => {
  const event = { kind: "delivery_assigned", driver_id: "courier" };
  assert.equal(driverNotification(event, "courier"), "/compte/livraisons?vue=livreur");
  assert.equal(driverNotification(event, "other"), null);
  assert.equal(driverNotification(event, undefined), null);
  assert.equal(driverNotification({ kind: "delivery_request" }, "courier"), "/compte/livraisons?vue=livreur");
  assert.equal(driverNotification({ kind: "delivery_code" }, "courier"), null);
});

test("old or incomplete product links are handled before loading the order", () => {
  const product = "0168b172-52f5-491e-8204-000000000001";
  assert.equal(isCheckoutProductId(product), true);
  for (const value of ["", "ancien", undefined, [product], product.slice(1)]) {
    assert.equal(isCheckoutProductId(value), false);
  }
});
