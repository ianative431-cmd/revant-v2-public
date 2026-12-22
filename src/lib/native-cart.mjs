// The client reports the price it displayed. Only the current catalogue and the
// existing transactional guest checkout may determine the amounts and stock.
export function sameOffer(items, products, subtotal, currency) {
  const byId = new Map(products.map((p) => [p.id, p]));
  let total = 0;
  const quantities = new Map();
  if (!items.length) return false;
  for (const { product_id, quantity, variant_label } of items) {
    const p = byId.get(product_id);
    if (
      !p ||
      p.status !== "active" ||
      p.currency !== currency ||
      p.shop_id !== products[0].shop_id
    )
      return false;
    const units = (quantities.get(product_id) ?? 0) + quantity;
    if (units > p.stock_quantity) return false;
    quantities.set(product_id, units);
    if (p.product_type === "clothing" && Object.keys(p.size_stock).length) {
      if (
        !variant_label ||
        !Number.isSafeInteger(p.size_stock[variant_label]) ||
        p.size_stock[variant_label] < quantity
      )
        return false;
    } else if (variant_label !== null) return false;
    total += p.base_price * quantity;
  }
  return Number.isSafeInteger(total) && total === subtotal;
}
