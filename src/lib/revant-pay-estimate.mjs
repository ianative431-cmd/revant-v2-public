// Illustration only. Rate is expressed in millionths so rounding happens once, in whole FCFA.
export function estimateSale(price, shipping, percent) {
  const whole = (value) =>
    typeof value === "string" && /^\d{1,10}$/.test(value) && Number(value) <= 1_000_000_000;
  if (
    !whole(price) ||
    Number(price) === 0 ||
    !whole(shipping) ||
    typeof percent !== "string" ||
    !/^\d{1,3}([.,]\d{1,4})?$/.test(percent)
  )
    return null;
  const [integer, decimals = ""] = percent.split(/[.,]/);
  const rate = Number(integer) * 10_000 + Number(decimals.padEnd(4, "0"));
  if (rate > 1_000_000) return null;
  const commission = Math.floor((Number(price) * rate + 500_000) / 1_000_000);
  return { total: Number(price) + Number(shipping), commission, seller: Number(price) - commission };
}
