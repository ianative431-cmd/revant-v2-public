import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getCurrentUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isId } from "@/server/services/payments/sandbox.mjs";

export const hiddenShopIds = cache(async (): Promise<string[]> => {
  const user = await getCurrentUser();
  if (!user) return [];
  const db = (await createSupabaseServerClient()) as unknown as SupabaseClient;
  const { data: blocks, error } = await db.from("user_blocks").select("blocked_id").eq("blocker_id", user.id);
  if (error) throw new Error("Blocages indisponibles");
  const owners = blocks?.map((b) => b.blocked_id).filter(isId) ?? [];
  const ids: string[] = [];
  for (let i = 0; i < owners.length; i += 80) {
    const { data, error } = await db
      .from("shops")
      .select("id")
      .in("owner_id", owners.slice(i, i + 80));
    if (error) throw new Error("Boutiques bloquées indisponibles");
    ids.push(...(data ?? []).map((s) => s.id as string).filter(isId));
  }
  return ids;
});
