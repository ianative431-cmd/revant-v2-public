/** One parser for the initial render and subsequent feed requests.
 * @param {URLSearchParams} params
 * @returns {{ minPrice?: number, maxPrice?: number, priceOrder?: 'asc' | 'desc', inStockOnly: boolean }}
 */
export function catalogOptions(params) {
  const price = (key) => {
    const raw = params.get(key);
    return raw && /^\d{1,10}$/.test(raw) ? Number(raw) : undefined;
  };
  const sort = params.get("tri");
  return {
    minPrice: price("min"),
    maxPrice: price("max"),
    priceOrder: sort === "asc" || sort === "desc" ? sort : undefined,
    inStockOnly: params.get("stock") === "1",
  };
}

/** @param {ReturnType<typeof catalogOptions>} options */
export function catalogParams(options) {
  const params = new URLSearchParams();
  if (options.minPrice !== undefined) params.set("min", String(options.minPrice));
  if (options.maxPrice !== undefined) params.set("max", String(options.maxPrice));
  if (options.priceOrder) params.set("tri", options.priceOrder);
  if (options.inStockOnly) params.set("stock", "1");
  return params;
}
