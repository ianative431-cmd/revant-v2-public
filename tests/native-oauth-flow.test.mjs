import test from "node:test";
import assert from "node:assert/strict";
import { createNativeOAuthFlow } from "../src/lib/native-oauth-flow.mjs";

function fixture() {
  const values = new Map();
  const storage = { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k) };
  let time = 1000;
  return { make: () => createNativeOAuthFlow(() => storage, () => time), advance: ms => { time += ms; } };
}
test("old launch callback without pending flow is ignored", () => {
  assert.equal(fixture().make().claim(), false);
});
test("pending flow survives recreation but is claimed exactly once", () => {
  const f = fixture();
  f.make().begin();
  assert.equal(f.make().claim(), true);
  assert.equal(f.make().claim(), false);
});
test("expired and cancelled flows cannot be replayed", () => {
  const f = fixture();
  f.make().begin();
  f.advance(16 * 60 * 1000);
  assert.equal(f.make().claim(), false);
  const flow = f.make();
  flow.begin();
  flow.clear();
  assert.equal(flow.claim(), false);
});
test("unavailable storage retains a single in-memory attempt", () => {
  const flow = createNativeOAuthFlow(() => { throw new Error("unavailable"); }, () => 1000);
  flow.begin();
  assert.equal(flow.claim(), true);
  assert.equal(flow.claim(), false);
});
