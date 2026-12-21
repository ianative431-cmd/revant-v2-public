import "server-only";
import { hiddenShopIds } from "@/server/messages/hidden-shops";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Product } from "@/types/product";

const PRODUCT_SELECT =
  "id, shop_id, name, description, base_price, currency, stock_quantity, product_type, size_stock, perfume_volume_ml, status, slug, category_id, created_at, updated_at, categories(name), product_images(image_url, sort_order)";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ProductRow = {
  id: string;
  shop_id: string;
  name: string;
  description: string | null;
  base_price: number;
  currency: string;
  stock_quantity: number;
  product_type: string;
  size_stock: Record<string, number> | null;
  perfume_volume_ml: number | null;
  status: Product["status"];
  slug: string;
  category_id: string | null;
  created_at: string;
  updated_at: string;
  categories: { name: string } | null;
  product_images: { image_url: string; sort_order: number }[] | null;
};

function mapRow(row: ProductRow): Product {
  const images = [...(row.product_images ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((img) => img.image_url);

  return {
    id: row.id,
    shop_id: row.shop_id,
    name: row.name,
    description: row.description,
    base_price: row.base_price,
    currency: row.currency,
    stock_quantity: row.stock_quantity,
    product_type: row.product_type ?? "other",
    size_stock: row.size_stock ?? {},
    perfume_volume_ml: row.perfume_volume_ml,
    status: row.status,
    slug: row.slug,
    category_id: row.category_id,
    categoryName: row.categories?.name ?? null,
    images,
    ratingAverage: null,
    reviewCount: 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * Enrichit une page de catalogue en une seule requête groupée.
 * Seuls les avis publiés sont comptabilisés ; aucune note n'est simulée.
 * Une indisponibilité des avis ne doit pas rendre le catalogue inaccessible.
 */
async function addPublishedReviewSummaries(
  supabase: SupabaseClient,
  products: Product[],
): Promise<Product[]> {
  if (products.length === 0) return products;

  const productIds = products.map((product) => product.id);
  const { data, error } = await supabase
    .from("reviews")
    .select("product_id,rating")
    .eq("is_published", true)
    .in("product_id", productIds);

  if (error || !data) return products;

  const summaries = new Map<string, { total: number; count: number }>();
  for (const review of data) {
    if (!review.product_id) continue;
    const current = summaries.get(review.product_id) ?? { total: 0, count: 0 };
    current.total += Number(review.rating) || 0;
    current.count += 1;
    summaries.set(review.product_id, current);
  }

  return products.map((product) => {
    const summary = summaries.get(product.id);
    return {
      ...product,
      ratingAverage: summary && summary.count > 0 ? summary.total / summary.count : null,
      reviewCount: summary?.count ?? 0,
    };
  });
}

export async function getActiveProducts(
  supabase: SupabaseClient,
  options?: {
    categoryId?: string;
    productType?: "clothing" | "perfume";
    limit?: number;
    offset?: number;
    searchTerm?: string;
    inStockOnly?: boolean;
    excludeIds?: string[];
    minPrice?: number;
    maxPrice?: number;
    priceOrder?: "asc" | "desc";
    includeIds?: string[];
  }
): Promise<Product[]> {
  let query = supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("status", "active");
  const hidden = await hiddenShopIds();
  if (hidden.length) query = query.not("shop_id","in","("+hidden.join(",")+")");
  if (options?.includeIds) {
    if (!options.includeIds.length) return [];
    query = query.in("id", options.includeIds);
  }
  if (options?.minPrice !== undefined || options?.maxPrice !== undefined) {
    query = query.eq("currency", "XOF");
    if (options.minPrice !== undefined) query = query.gte("base_price", options.minPrice);
    if (options.maxPrice !== undefined) query = query.lte("base_price", options.maxPrice);
  }
  if (options?.priceOrder) {
    query = query.order("base_price", { ascending: options.priceOrder === "asc" });
  }
  query = query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(options?.offset ?? 0, (options?.offset ?? 0) + (options?.limit ?? 24) - 1);

  if (options?.categoryId) {
    query = query.eq("category_id", options.categoryId);
  }
  if (options?.productType) {
    query = query.eq("product_type", options.productType);
  }
  if (options?.inStockOnly) {
    query = query.gt("stock_quantity", 0);
  }
  const excludeIds = [...new Set((options?.excludeIds ?? []).filter((id) => UUID_PATTERN.test(id)))].slice(0, 32);
  if (excludeIds.length === 1) {
    query = query.neq("id", excludeIds[0]);
  } else if (excludeIds.length > 1) {
    query = query.not("id", "in", `(${excludeIds.join(",")})`);
  }
  if (options?.searchTerm) {
    const safeTerm = options.searchTerm.replace(/[%,()]/g, " ").trim();
    if (safeTerm) query = query.or(`name.ilike.%${safeTerm}%,description.ilike.%${safeTerm}%`);
  }

  const { data, error } = await query.returns<ProductRow[]>();
  if (error) throw error;
  return addPublishedReviewSummaries(supabase, (data ?? []).map(mapRow));
}

export async function getProductsForShop(
  supabase: SupabaseClient,
  shopId: string
): Promise<Product[]> {
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false })
    .returns<ProductRow[]>();

  if (error) throw error;
  return (data ?? []).map(mapRow);
}

// Fetch the seller with the listing in the same RLS-protected request.
export async function getProductDetails(supabase: SupabaseClient, id: string) {
  type Detail = ProductRow & { shops: { slug: string; name: string; owner_id: string } | null };
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT + ", shops!products_shop_id_fkey(slug,name,owner_id)")
    .eq("id", id)
    .eq("status", "active")
    .maybeSingle()
    .returns<Detail>();
  if (error) throw error;
  return data ? { product: mapRow(data), shop: data.shops } : null;
}

export async function getProductById(
  supabase: SupabaseClient,
  id: string
): Promise<Product | null> {
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("id", id)
    .maybeSingle()
    .returns<ProductRow>();

  if (error) throw error;
  return data ? mapRow(data) : null;
}

export async function getProductsByIds(
  supabase: SupabaseClient,
  ids: string[]
): Promise<Product[]> {
  const normalizedIds = [...new Set(ids.filter((id) => UUID_PATTERN.test(id)))].slice(0, 20);
  if (normalizedIds.length === 0) return [];

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .in("id", normalizedIds)
    .returns<ProductRow[]>();

  if (error) throw error;
  return (data ?? []).map(mapRow);
}

/** Public storefront query: never return drafts, pending, rejected or archived listings. */
export async function getActiveProductsForShop(
  supabase: SupabaseClient,
  shopId: string
): Promise<Product[]> {
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("shop_id", shopId)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .returns<ProductRow[]>();

  if (error) throw error;
  return addPublishedReviewSummaries(supabase, (data ?? []).map(mapRow));
}
