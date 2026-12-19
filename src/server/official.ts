import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
export async function officialTier(key: "shop_id" | "profile_id", id: string) {
  const { data } = await createSupabaseAdminClient()
    .from("official_badges")
    .select("tier")
    .eq(key, id)
    .maybeSingle();
  return data?.tier;
}
