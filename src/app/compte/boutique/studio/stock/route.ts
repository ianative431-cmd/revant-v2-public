import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { getShopByOwnerId } from "@/server/shops/shops";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { activeShops, stockOf } from "@/server/studio/access";
function quote(value: string) {
  const text = value.replace(/[\r\n\t]/g, " ").replaceAll('"', '""');
  return '"' + (/^[\s]*[+=@-]/.test(text) ? "'" : "") + text + '"';
}
export async function GET() {
  const user = await requireUserWithLegalConsent();
  const own = await getShopByOwnerId(await createSupabaseServerClient(), user.id);
  const [shop] = own ? await activeShops([own.id]) : [];
  if (shop?.owner_id !== user.id || shop.tier !== "pro") return new Response(null, { status: 403 });
  const stock = await stockOf(shop.id);
  const csv = [
    "Référence;Article;Stock;Seuil",
    ...stock.map((p) => [quote(p.id), quote(p.name), p.stock_quantity, p.threshold].join(";")),
  ].join("\r\n");
  return new Response("\uFEFF" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="revant-stock.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
