import test from "node:test";
import assert from "node:assert/strict";
import { DAY_MS, dayStart, periodKey } from "../src/lib/niamey-calendar.mjs";

test("finance and withdrawals start a new day at midnight in Niamey", () => {
  const midnight = Date.parse("2026-12-31T23:00:00Z");
  assert.equal(dayStart(midnight), midnight);
  assert.equal(dayStart(midnight - 1), midnight - DAY_MS);
  assert.equal(periodKey(midnight - 1), "2026-12-31");
  assert.equal(periodKey(midnight), "2027-01-01");
  assert.equal(periodKey(midnight, "month"), "2027-01-01");
  assert.equal(periodKey(midnight, "week"), "2026-12-28");
  assert.equal(periodKey(new Date("2027-01-03T23:00:00Z"), "week"), "2027-01-04");
});
