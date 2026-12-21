import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUser } from "@/server/auth/session";

export type RequestStatus = {
  status: "none" | "requested" | "reviewing" | "staff" | "cancelled" | "error";
  id?: string;
  created_at?: string;
  reviewed_at?: string | null;
};
export async function privacyRequest(
  action: "status" | "request" | "cancel",
  requestId: string | null = null,
): Promise<RequestStatus> {
  await requireUser();
  const db = (await createSupabaseServerClient(AbortSignal.timeout(8000))) as unknown as SupabaseClient;
  const { data, error } = await db.rpc("customer_privacy_request", {
    p_action: action,
    p_request: requestId,
  });
  if (error || !data || !["none", "requested", "reviewing", "staff", "cancelled"].includes(data.status))
    return { status: "error" };
  return data as RequestStatus;
}
