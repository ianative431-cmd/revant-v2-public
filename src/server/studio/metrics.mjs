export function shopTier(legacy, tier) {
  if (tier === undefined || tier === null) return legacy ? "pro" : "simple";
  return ["certified", "pro"].includes(tier) ? tier : "simple";
}

export function salesSummary(orders, shopId, costs, now) {
  const prices = new Map(costs.filter((c) => c.shop_id === shopId).map((c) => [c.product_id, c.cost]));
  let count = 0,
    total = 0,
    units = 0,
    covered = 0,
    margin = 0;
  const leaders = new Map();
  for (const o of orders) {
    const date = Date.parse(o.delivered_at);
    if (o.status !== "delivered" || !Number.isFinite(date) || date > now || date < now - 30 * 86400000)
      continue;
    let matched = false;
    for (const item of o.items) {
      if (item.shop_id !== shopId || item.currency.trim() !== "XOF") continue;
      matched = true;
      total += item.line_total;
      units += item.quantity;
      const best = leaders.get(item.product_id) ?? { name: item.product_name, units: 0 };
      best.units += item.quantity;
      leaders.set(item.product_id, best);
      if (prices.has(item.product_id)) {
        margin += item.line_total - item.quantity * prices.get(item.product_id);
        covered += item.quantity;
      }
    }
    if (matched) count++;
  }
  return {
    count,
    total,
    units,
    margin: covered ? margin : null,
    covered,
    best: [...leaders.values()].sort((a, b) => b.units - a.units)[0],
  };
}

export function canFeature(post, product, shop, now) {
  return !!(
    shop &&
    product &&
    product.shop_id === post.shop_id &&
    product.id === post.product_id &&
    shop.id === post.shop_id &&
    post.state === "active" &&
    Date.parse(post.ends_at) > now &&
    (post.kind === "story" || (post.kind === "boost" && shop.tier === "pro" && post.reviewed_by)) &&
    product.status === "active" &&
    product.images[0] &&
    product.stock_quantity > 0
  );
}
