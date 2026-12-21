import { hiddenShopIds } from "@/server/messages/hidden-shops";
import { studioDb } from "@/server/studio/db";
import { activeShops } from "@/server/studio/access";
import { canFeature } from "@/server/studio/metrics.mjs";
import { getProductsByIds } from "@/server/products/products";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import Viewer from "./Viewer";

async function loadHighlights() {
  try {
    const db = studioDb(3000);
    const now = Date.now();
    const recent = (kind: "story" | "boost", limit: number) =>
      db
        .from("studio_publications")
        .select("*")
        .eq("state", "active")
        .eq("kind", kind)
        .gt("ends_at", new Date(now).toISOString())
        .order("ends_at", { ascending: false })
        .limit(limit);
    const [stories, boosts] = await Promise.all([recent("story", 14), recent("boost", 6)]);
    const posts = [...(stories.data ?? []), ...(boosts.data ?? [])];
    if (!posts.length) return null;
    const [shops, products, hidden] = await Promise.all([
      activeShops([...new Set(posts.map((p) => p.shop_id))]),
      getProductsByIds(
        await createSupabaseServerClient(),
        posts.map((p) => p.product_id),
      ),
      hiddenShopIds(),
    ]);
    const items = posts.flatMap((post) => {
      const product = products.find((p) => p.id === post.product_id),
        shop = shops.find((s) => s.id === post.shop_id);
      if (!product || !shop || hidden.includes(shop.id) || !post.ends_at || !canFeature(post, product, shop, now)) return [];
      return [
        {
          id: post.id,
          url: "/produit/" + product.id,
          kind: post.kind,
          shop: shop.name,
          title: product.name,
          photo: product.images[0],
          price:
            product.base_price.toLocaleString("fr-FR") +
            " " +
            (product.currency === "XOF" ? "FCFA" : product.currency),
          ends: Date.parse(post.ends_at),
        },
      ];
    });
    return items;
  } catch {
    return null;
  }
}

export default async function Spotlights() {
  const items = await loadHighlights();
  return items?.length ? <Viewer initial={items} /> : null;
}
