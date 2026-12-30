import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const traps = new Set(["/wp-admin", "/wp-login.php", "/phpmyadmin", "/administrator", "/admin-login"]);
export function isDecoy(path: string) {
  return traps.has(path.toLowerCase().replace(/\/$/, ""));
}

// Deliberately no request parameter. Never inspect credentials or log the query string.
export async function recordSignal(kind: "decoy" | "invalid" | "limit" | "mfa") {
  try {
    const db = createSupabaseAdminClient(AbortSignal.timeout(1000));
    const { error } = await db.rpc("revant_security_signal", { p_kind: kind });
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}
