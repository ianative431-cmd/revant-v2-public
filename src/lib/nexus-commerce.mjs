/**
 * REVANT NEXUS — pure, bounded commercial ranking and analytics primitives.
 * No storage, network, identity, payment or administrative side effects.
 */
export const EVENT_TYPES = Object.freeze(["product_impression", "product_click", "product_view", "favorite_add", "cart_add", "cart_remove", "checkout_start"]);
const EVENT_SET = new Set(EVENT_TYPES);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function canCollectAnalytics(consent) {
  return consent?.categories?.analytics === true;
}
export function canPersonalize(consent) {
  return canCollectAnalytics(consent) && consent?.categories?.personalization === true;
}
/** Untrusted browser events are never purchase confirmations. Strip all arbitrary metadata. */
export function normalizeCommerceEvent(input, consent) {
  if (!canCollectAnalytics(consent) || !input || !EVENT_SET.has(input.type) || typeof input.productId !== "string" || !UUID.test(input.productId)) return null;
  return { type: input.type, productId: input.productId.toLowerCase() };
}
function unit(x, fallback = 0) {
  return typeof x === "number" && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : fallback;
}
/** Beta prior prevents one sale or a tiny sample from dominating rankings. */
export function smoothedConversion(purchases, exposures, alpha = 1, beta = 19) {
  if (![purchases, exposures, alpha, beta].every(Number.isFinite) ||
      purchases < 0 || exposures < purchases || alpha <= 0 || beta <= 0) throw new RangeError("Invalid conversion inputs");
  return (purchases + alpha) / (exposures + alpha + beta);
}
export function scoreProduct(product, consent) {
  if (!product || product.active !== true || !Number.isFinite(product.stock) || product.stock <= 0) return null;
  const interest = canPersonalize(consent) ? unit(product.interest, 0.5) : 0.5;
  const conversion = smoothedConversion(product.purchases ?? 0, product.exposures ?? 0);
  const quality = unit(product.quality, 0.5);
  const trend = unit(product.trend, 0.5);
  const availability = unit(product.availability, 0.5);
  const novelty = unit(product.novelty, 0.5);
  return 0.30 * interest + 0.25 * conversion + 0.15 * quality + 0.15 * trend + 0.10 * availability + 0.05 * novelty;
}
/** Stable deterministic ordering; unpublished/out-of-stock products never promoted. */
export function rankProducts(products, consent) {
  return products.map((product, index) => ({ product, index, score: scoreProduct(product, consent) }))
    .filter(row => row.score !== null)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(row => ({ product: row.product, score: row.score }));
}
export function conversionRate(conversions, visitors) {
  if (!Number.isSafeInteger(conversions) || !Number.isSafeInteger(visitors) || conversions < 0 || visitors < conversions) throw new RangeError("Invalid funnel counts");
  return visitors === 0 ? null : conversions / visitors;
}

/** Non-personalized contextual recommendations. Uses only verified catalog
 * attributes; missing sales/trend data are neutral, not fabricated. */
export function rankContextualProducts(products, now = Date.now()) {
  return products.map((product,index)=>{
    const n = Number.isSafeInteger(product.reviewCount) ? Math.max(0,product.reviewCount) : 0;
    const quality = (unit(Number.isFinite(product.ratingAverage) ? product.ratingAverage/5 : 0.5)*n+5)/(n+10);
    const timestamp = Date.parse(product.created_at);
    const ageDays = Number.isFinite(timestamp) ? Math.max(0,(now-timestamp)/86400000) : null;
    const score = scoreProduct({
      active:product.status==="active",stock:product.stock_quantity,
      quality,novelty:ageDays===null?0.5:Math.exp(-ageDays/30),
      availability:1-Math.exp(-Math.max(0,product.stock_quantity)/5)
    },null);
    return {product,index,score};
  }).filter(row=>row.score!==null)
    .sort((a,b)=>b.score-a.score||a.index-b.index)
    .map(row=>row.product);
}
