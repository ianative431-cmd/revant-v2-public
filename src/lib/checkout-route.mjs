const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isCheckoutProductId(value) {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** Keep the choice on retry without putting contact details in the URL. */
export function checkoutRoute(productId, quantity, variant, error) {
  const params = new URLSearchParams({ productId });
  if (Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= 99) {
    params.set("quantity", String(quantity));
  }
  const label = variant?.trim();
  if (label && label.length <= 50) params.set("variantLabel", label);
  if (error) params.set("erreur", error);
  return "/commande/visiteur?" + params;
}
