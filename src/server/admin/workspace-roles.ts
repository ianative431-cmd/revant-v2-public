import "server-only";
import { cache } from "react";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const workspaceRoles = cache(async (userId: string): Promise<string[]> => {
  const db = createSupabaseAdminClient() as unknown as {
    from: (table: string) => {
      select: (fields: string) => {
        eq: (
          key: string,
          value: string,
        ) => {
          eq: (
            key: string,
            value: boolean,
          ) => { maybeSingle: () => Promise<{ data: { workspace_roles?: unknown } | null; error: unknown }> };
        };
      };
    };
  };
  const { data, error } = await db
    .from("admin_access_identities")
    .select("workspace_roles")
    .eq("user_id", userId)
    .eq("active", true)
    .maybeSingle();
  const roles = data?.workspace_roles;
  return !error && Array.isArray(roles) ? roles.filter((r) => typeof r === "string") : [];
});
