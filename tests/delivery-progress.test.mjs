import test from "node:test";
import assert from "node:assert/strict";
import { deliveryProgress, canRequestDelivery } from "../src/lib/delivery-progress.mjs";

test("delivery stages reflect actual assignments and terminal order states", () => {
  for (const [status, step] of [
    ["assigned", 2],
    ["picked_up", 3],
    ["in_transit", 4],
    ["delivered", 5],
  ]) {
    assert.equal(deliveryProgress("confirmed", { status }).step, step);
  }
  for (const status of ["refunded", "cancelled", "delivered"]) {
    assert.equal(deliveryProgress(status, { status: "in_transit" }).group, "terminees");
  }
  assert.equal(deliveryProgress("disputed", { status: "delivered" }).group, "incidents");
  assert.equal(deliveryProgress("confirmed", { status: "failed" }).group, "incidents");
  assert.equal(deliveryProgress("pending", null).step, 0);
});
test("only confirmed, unclaimed orders without a prior request offer dispatch", () => {
  assert.ok(canRequestDelivery("confirmed", null));
  assert.ok(canRequestDelivery("confirmed", { status: "unassigned" }));
  for (const status of ["pending", "cancelled", "delivered", "refunded", "disputed"])
    assert.ok(!canRequestDelivery(status, null));
  for (const delivery of [
    { status: "unassigned", requested_at: "2026-01-01" },
    { status: "unassigned", driver_id: "x" },
    { status: "assigned" },
    { status: "failed" },
  ])
    assert.ok(!canRequestDelivery("confirmed", delivery));
});
