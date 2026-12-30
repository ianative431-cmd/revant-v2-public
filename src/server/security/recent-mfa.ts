import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// A token refresh changes iat, not the time when the operator entered the code.
export async function recentMfa(actor: string) {
  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims || claims.sub !== actor || claims.aal !== "aal2" ||
      !claims.session_id || !Array.isArray(claims.amr)) return null;
  const now = Math.floor(Date.now() / 1000);
  const recent = claims.amr.some(method => {
    if (!method || typeof method !== "object" || !["totp", "mfa/totp"].includes(method.method)) return false;
    return Number.isSafeInteger(method.timestamp) && method.timestamp <= now && now - method.timestamp < 300;
  });
  return recent ? claims.session_id : null;
}
