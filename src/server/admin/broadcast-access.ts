import "server-only";

import { getCurrentUserPermissions, getCurrentUserRole, requireAdmin } from "@/server/auth/roles";
import { workspaceRoles } from "./workspace-roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// A support operator can inspect conversation metadata without being allowed to broadcast.
export async function messageAccess() {
  const actor = await requireAdmin();
  const [role, permissions] = await Promise.all([getCurrentUserRole(), getCurrentUserPermissions()]);
  const owner = role === "super_admin";
  const support = permissions.includes("support.manage");
  const canView = owner || support || permissions.includes("messages.view");
  const communication = role === "admin" && permissions.includes("marketing.manage") &&
    permissions.includes("messages.view") && (await workspaceRoles(actor.id)).includes("communication");

  let canSend = false;
  if (owner || communication) {
    const { data, error } = await createSupabaseAdminClient()
      .from("profiles").select("is_suspended").eq("id", actor.id).maybeSingle();
    canSend = !error && data?.is_suspended === false;
  }
  return { actor, owner, canView, support, canSend };
}
