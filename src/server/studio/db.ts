import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type Terms = {
  order_id: string;
  shop_id: string;
  buyer_id: string;
  fee: number;
  subtotal: number;
  revision: string;
  state: "proposed" | "declined" | "accepted";
  updated_at: string;
};
export type Publication = {
  id: string;
  shop_id: string;
  product_id: string;
  kind: "story" | "boost";
  state: "active" | "pending" | "declined" | "stopped";
  created_at: string;
  ends_at: string | null;
  reviewed_by: string | null;
};
type Member = {
  shop_id: string;
  user_id: string;
  invited_by: string;
  state: "accepted" | "invited" | "declined";
  created_at: string;
};
type Cost = { shop_id: string; product_id: string; cost: number; threshold: number };
type Table<Row> = { Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: [] };
type Extended = {
  public: Omit<Database["public"], "Tables" | "Functions"> & {
    Tables: Database["public"]["Tables"] & {
      delivery_terms: Table<Terms>;
      studio_publications: Table<Publication>;
      studio_members: Table<Member>;
      studio_costs: Table<Cost>;
    };
    Functions: Database["public"]["Functions"] & {
      respond_delivery_terms: {
        Args: {
          p_order: string;
          p_actor: string;
          p_revision: string | null;
          p_action: string;
          p_fee: number | null;
        };
        Returns: boolean;
      };
      studio_publish: {
        Args: { p_actor: string; p_shop: string; p_product: string; p_kind: string };
        Returns: boolean;
      };
    };
  };
};
export function studioDb(ms = 6000) {
  return createSupabaseAdminClient(AbortSignal.timeout(ms)) as unknown as SupabaseClient<Extended>;
}

export async function termsFor(ids: string[], owner: { buyer: string } | { shop: string }) {
  const map = new Map<string, Terms>();
  if (!ids.length) return map;
  const db = studioDb();
  for (let i = 0; i < ids.length; i += 60) {
    const query = db
      .from("delivery_terms")
      .select("*")
      .in("order_id", ids.slice(i, i + 60));
    const { data, error } = await ("buyer" in owner
      ? query.eq("buyer_id", owner.buyer)
      : query.eq("shop_id", owner.shop));
    if (error) return null;
    for (const row of data ?? []) map.set(row.order_id, row);
  }
  return map;
}
