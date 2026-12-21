import { isCheckoutProductId } from "./checkout-route.mjs";

// A retired local reference must not prevent the whole batch from refreshing.
export function stockProductIds(lines) {
  return [...new Set(lines.map((line) => line.id).filter(isCheckoutProductId))];
}

/** Never trust a local cart for checkout. This only provides immediate UI feedback. */
export function stockLimit(product, variant) {
  if (!product) return 0;
  const stock = Number(product.stock_quantity);
  const sizes = product.product_type === "clothing" ? product.size_stock : null;
  const bySize = sizes && Object.keys(sizes).length ? sizes[variant] : variant ? 0 : stock;
  return Number.isSafeInteger(stock) && Number.isSafeInteger(bySize)
    ? Math.max(0, Math.min(99, stock, bySize))
    : 0;
}
