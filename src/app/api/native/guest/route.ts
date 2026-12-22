import { createSupabaseServerClient } from "@/lib/supabase/server";
import { locations } from "@/lib/niger.mjs";
import { sameOffer } from "@/lib/native-cart.mjs";
import { getProductsByIds } from "@/server/products/products";
import {
  checkGuestCheckoutRateLimit,
  normalizeGuestCart,
  createBatch,
  UUID_V4_PATTERN,
} from "@/server/orders/guest-batch";

function reply(status: number, number?: string) {
  return Response.json(number ? { number } : { ok: false }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(req: Request) {
  // Public guest flow only. No session, account identifier or tracking token is accepted.
  if (
    req.headers.get("x-revant-action") !== "guest-order" ||
    req.headers.get("sec-fetch-site") === "cross-site" ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return reply(403);
  const size = Number(req.headers.get("content-length"));
  if (!Number.isInteger(size) || size < 1 || size > 16384) return reply(400);
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.items)) return reply(400);
  const field = (key: string): string =>
    typeof body[key] === "string" ? body[key].trim() : "";
  const idempotencyKey = field("idempotencyKey");
  const region = field("region"),
    city = field("city"),
    name = field("name"),
    phone = field("phone"),
    address = field("address");
  const items = normalizeGuestCart(JSON.stringify(body.items));
  if (
    !items ||
    !UUID_V4_PATTERN.test(idempotencyKey) ||
    name.length < 2 ||
    name.length > 100 ||
    !/^[+ ()0-9-]{8,24}$/.test(phone) ||
    !/^\d{8,15}$/.test(phone.replace(/\D/g, "")) ||
    !locations(region).includes(city) ||
    address.length < 5 ||
    address.length > 300 ||
    body.website
  )
    return reply(400);
  const tokenSecret =
    process.env.GUEST_ORDER_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!tokenSecret || tokenSecret.length < 32) return reply(503);
  try {
    if (!(await checkGuestCheckoutRateLimit(phone))) return reply(429);
    const db = await createSupabaseServerClient();
    const products = await getProductsByIds(
      db,
      items.map((i) => i.product_id),
    );
    if (!sameOffer(items, products, body.subtotal, field("currency")))
      return reply(409);
    const { data, error } = await createBatch({
      items,
      idempotencyKey,
      tokenSecret,
      name,
      phone,
      city: region === city ? city : city + " (" + region + ")",
      address,
      website: "",
      buyerId: null,
    });
    if (error || !data?.order_number)
      return reply(
        /unavailable|variant|mixed_/.test(error?.message ?? "") ? 409 : 503,
      );
    return reply(200, data.order_number);
  } catch {
    return reply(503);
  }
}
