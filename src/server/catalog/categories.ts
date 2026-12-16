import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
};

/**
 * Catégories réelles (table categories, gérée pour l'instant en base
 * directement). Remplace l'ancienne liste codée en dur — toute
 * modification se fait désormais dans Supabase, pas dans le code.
 */
export async function getActiveCategories(supabase: SupabaseClient): Promise<Category[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, description, image_url")
    .eq("is_active", true)
    .order("sort_order");

  if (error) throw error;
  return data ?? [];
}

/** Count in Postgres to avoid a separate request for every category. RLS applies. */
export async function categoryDirectory(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("categories")
    .select("id,name,slug,description,image_url,products(count)")
    .eq("is_active", true)
    .eq("products.status", "active")
    .order("sort_order");
  if (error || !data)
    return (await getActiveCategories(supabase)).map((row) => ({ ...row, count: null as number | null }));
  return data
    .map(({ products, ...category }) => ({ ...category, count: Number(products?.[0]?.count ?? 0) }))
    .sort((a, b) => b.count - a.count);
}
