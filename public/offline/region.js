// The online shop and the offline reader share the same display preferences.
// Prices in storage, checkout requests and order records always use the seller's currency.
export const REGION_COOKIE = "revant-region";
export const RATES_KEY = "revant-display-rates-v1";
export const COUNTRIES = ["NE", "BJ", "BF", "CI", "FR", "GW", "ML", "NG", "SN", "TG"];
export const REGIONS = new Map([
  ["NE", ["Niger", "227"]],
  ["BJ", ["Bénin", "229"]],
  ["BF", ["Burkina Faso", "226"]],
  ["CI", ["Côte d’Ivoire", "225"]],
  ["FR", ["France", "33"]],
  ["GW", ["Guinée-Bissau", "245"]],
  ["ML", ["Mali", "223"]],
  ["NG", ["Nigeria", "234"]],
  ["SN", ["Sénégal", "221"]],
  ["TG", ["Togo", "228"]],
]);
export const LANGUAGES = { fr: "Français", en: "English", ha: "Hausa" };
export const CURRENCIES = ["XOF", "EUR", "USD", "NGN"];
export const XOF_PER_EURO = 655.957; // Fixed BCEAO parity.

/** @param {string | undefined} [raw] */
export function parseRegion(raw) {
  const [language, country, currency] = (raw || "").split(".");
  return {
    language: language === "en" || language === "ha" ? language : "fr",
    country: COUNTRIES.includes(country) ? country : "NE",
    currency: CURRENCIES.includes(currency) ? currency : "XOF",
  };
}

export function readRegionCookie(cookies) {
  return cookies
    .split(/;\s*/)
    .find((part) => part.startsWith(REGION_COOKIE + "="))
    ?.slice(REGION_COOKIE.length + 1);
}

export function floatingCurrency(currency) {
  return currency === "USD" || currency === "NGN";
}

/** @returns {{date:string, USD:number, NGN:number} | null} */
export function validRates(data, now = Date.now()) {
  if (!data || typeof data.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) return null;
  const stamp = Date.parse(data.date);
  if (
    !Number.isFinite(stamp) ||
    new Date(stamp).toISOString().slice(0, 10) !== data.date ||
    stamp > now ||
    now - stamp >= 7 * 86400000
  )
    return null;
  if (![data.USD, data.NGN].every((n) => Number.isFinite(n) && n > 0)) return null;
  return { date: data.date, USD: data.USD, NGN: data.NGN };
}

export function cachedRates() {
  try {
    return validRates(JSON.parse(localStorage.getItem(RATES_KEY) || "null"));
  } catch {
    return null;
  }
}

/** @param {ReturnType<typeof parseRegion>} region
 * @param {ReturnType<typeof validRates>} rates */
export function regionalPrices(region, rates = null) {
  // Some Android builds lack Hausa locale data and fall back to the device language.
  const locale =
    region.country === "NG"
      ? "en-NG"
      : region.country === "FR" || region.language === "fr"
        ? "fr-FR"
        : "en-GB";
  const decimals = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const regular = new Intl.NumberFormat(locale);
  const rate = (code) =>
    code === "XOF" ? XOF_PER_EURO : code === "EUR" ? 1 : floatingCurrency(code) ? rates?.[code] : undefined;
  function original(amount, currency) {
    const format = currency === "EUR" || floatingCurrency(currency) ? decimals : regular;
    return format.format(amount) + " " + currency;
  }
  function estimate(amount, currency) {
    const from = rate(currency);
    const to = rate(region.currency);
    if (currency === region.currency || !from || !to) return null;
    const converted = (amount * to) / from;
    return "≈ " + original(region.currency === "XOF" ? Math.round(converted) : converted, region.currency);
  }
  const filterRate = rate(region.currency) / XOF_PER_EURO;
  return {
    locale,
    original,
    estimate,
    money: (amount, currency) => estimate(amount, currency) ?? original(amount, currency),
    filterRate: Number.isFinite(filterRate) && filterRate > 0 ? filterRate : null,
  };
}

// The catalogue API accepts whole XOF. Include every price rounded to the selected cent.
export function filterBound(value, key, filterRate) {
  const limit = (Math.round(value * 100) + (key === "min" ? -0.5 : 0.5)) / (100 * filterRate);
  return Math.max(0, Math.min(9999999999, Math.ceil(limit) - (key === "min" ? 0 : 1)));
}
