import "server-only";
import { studioDb } from "./db";
import { shopTier } from "./metrics.mjs";

export async function activeShops(ids: string[]) {
  const db = studioDb();
  if (!ids.length) return [];
  const [shops, badges] = await Promise.all([
    db.from("shops").select("id,name,owner_id,is_pro").eq("status", "active").in("id", ids),
    db.from("official_badges").select("shop_id,tier").in("shop_id", ids),
  ]);
  if (shops.error || badges.error) throw new Error("Statut de boutique indisponible.");
  return shops.data.map((s) => ({
    ...s,
    tier: shopTier(s.is_pro, badges.data.find((b) => b.shop_id === s.id)?.tier),
  }));
}

export async function stockOf(shopId: string) {
  const db = studioDb();
  const [products, settings] = await Promise.all([
    db
      .from("products")
      .select("id,name,stock_quantity,size_stock")
      .eq("status", "active")
      .eq("shop_id", shopId)
      .order("stock_quantity"),
    db.from("studio_costs").select("product_id,threshold").eq("shop_id", shopId),
  ]);
  if (products.error || settings.error) throw new Error("Stock indisponible.");
  const thresholds = new Map(settings.data.map((c) => [c.product_id, c.threshold]));
  return products.data.map((p) => ({ ...p, threshold: thresholds.get(p.id) ?? 3 }));
}
