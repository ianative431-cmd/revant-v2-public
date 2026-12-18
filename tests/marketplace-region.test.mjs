import test from "node:test";
import assert from "node:assert/strict";
import {
  filterBound,
  parseRegion,
  readRegionCookie,
  regionalPrices,
  validRates,
  XOF_PER_EURO,
} from "../public/offline/region.js";
import { translator } from "../public/offline/translations.js";

const now = Date.parse("2026-12-17T18:00Z");
const quotes = { date: "2026-12-17", USD: 1.1, NGN: 1500 };

test("regional choices survive a cookie round trip and ignore unsupported codes", () => {
  const raw = readRegionCookie("a=1; revant-region=ha.NG.NGN; other=2");
  assert.deepEqual(parseRegion(raw), { language: "ha", country: "NG", currency: "NGN" });
  assert.deepEqual(parseRegion(), { language: "fr", country: "NE", currency: "XOF" });
  assert.deepEqual(parseRegion("constructor.bad.__proto__"), parseRegion());
  assert.equal(readRegionCookie("abc-revant-region=en.NE.USD"), undefined);
});

test("only supported interface labels change", () => {
  for (const [language, cart] of [
    ["fr", "Panier"],
    ["en", "Cart"],
    ["ha", "Kwando"],
  ]) {
    const t = translator(language);
    assert.equal(t("Panier"), cart);
    assert.equal(t("Sweat à capuche"), "Sweat à capuche");
  }
});

test("BCEAO conversion works offline and preserves the price for checkout", () => {
  const eur = regionalPrices(parseRegion("en.NE.EUR"));
  assert.equal(eur.money(12500, "XOF"), "≈ 19.06 EUR");
  assert.equal(eur.original(12500, "XOF"), "12,500 XOF");
  assert.equal(eur.money(12.5, "EUR"), "12.50 EUR");
  assert.equal(eur.money(12500, "XAF"), "12,500 XAF");
  assert.equal(regionalPrices(parseRegion()).money(1, "EUR"), "≈ 656 XOF");
});

test("market rates reject stale, future, invalid or partial snapshots", () => {
  for (const bad of [
    { date: "2026-12-10" },
    { date: "2026-12-18" },
    { date: "2026-02-30" },
    { USD: 0 },
    { NGN: -1 },
    { NGN: "10" },
    { USD: Infinity },
    { USD: undefined },
  ]) {
    assert.equal(validRates({ ...quotes, ...bad }, now), null);
  }
  assert.deepEqual(validRates({ ...quotes, x: 7 }, now), quotes);
  const usd = parseRegion("en.NG.USD");
  assert.equal(regionalPrices(usd).money(100, "XOF"), "100 XOF");
  assert.equal(regionalPrices(usd, quotes).money(XOF_PER_EURO, "XOF"), "≈ 1.10 USD");
  assert.equal(regionalPrices(parseRegion("ha.NG.NGN"), quotes).money(XOF_PER_EURO, "XOF"), "≈ 1,500.00 NGN");
});

test("a price filter includes the exact displayed cents with canonical XOF bounds", () => {
  for (const code of ["EUR", "USD", "NGN"]) {
    const { filterRate } = regionalPrices(parseRegion("en.NE." + code), quotes);
    for (const amount of [0, 1, 1000, 5500, 12500, 1200000]) {
      const value = Number((amount * filterRate).toFixed(2));
      const min = filterBound(value, "min", filterRate);
      const max = filterBound(value, "max", filterRate);
      assert.ok(min <= amount && amount <= max);
      if (min) assert.ok(Number(((min - 1) * filterRate).toFixed(2)) < value);
      assert.ok(Number(((max + 1) * filterRate).toFixed(2)) > value);
    }
  }
});
