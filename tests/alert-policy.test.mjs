import test from "node:test";
import assert from "node:assert/strict";
import { alertPolicy } from "../supabase/functions/_shared/alert-policy.mjs";
test("marketing and referral require separate opt-in, even for an admin campaign", () => {
  assert.equal(alertPolicy("promotion", { category: "system" }, null, "1").enabled, false);
  assert.equal(alertPolicy("system", { category: "referrals" }, { promotions: true }, "1").enabled, false);
  assert.equal(alertPolicy("promotion", {}, { promotions: true }, "2").enabled, true);
  assert.equal(
    alertPolicy("promotion", {}, { web_push_enabled: false, promotions: true }, "2").enabled,
    false,
  );
  assert.equal(alertPolicy("promotion", {}, { promotions: true }, "2").urgent, false);
});
test("delivery types and seller events honour individual switches", () => {
  assert.equal(
    alertPolicy("delivery", { kind: "delivery_request" }, { delivery_assignments: false }, "id").enabled,
    false,
  );
  assert.equal(alertPolicy("system", { kind: "marketplace_sale" }, { orders: false }, "id").enabled, false);
  assert.equal(alertPolicy("system", { category: "delivery_issues" }, null, "id").urgent, true);
  assert.equal(
    alertPolicy("system", { kind: "support_ticket_update" }, { support: false }, "id").enabled,
    false,
  );
});
test("collapse alerts from the same conversation but preserve independent ones", () => {
  const thread = { conversation_id: "0168b172-52f5-491e-8204-a4a6bedeb2dc" };
  const tag = alertPolicy("message", thread, null, "a").tag;
  assert.equal(alertPolicy("message", thread, null, "b").tag, tag);
  assert.notEqual(alertPolicy("message", {}, null, "b").tag, tag);
});

test("the lock screen never contains message contents or delivery codes", async () => {
  const { lockScreenText } = await import("../supabase/functions/_shared/alert-policy.mjs");
  for (const input of [{ type: "message" }, { type: "delivery", data: { kind: "delivery_code" } }]) {
    const text = lockScreenText({ ...input, title: "123456", body: "123456" });
    assert.equal(JSON.stringify(text).includes("123456"), false);
  }
});
