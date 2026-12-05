import { resolveDeploymentMode } from "@/server/deployment-surface.mjs";
import { parseRecoveryDigest } from "@/server/auth/super-admin-recovery-config.mjs";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build" ||
      resolveDeploymentMode(process.env.REVANT_DEPLOYMENT_MODE, process.env.NODE_ENV) !== "super-admin-private") return;

  const value = process.env.REVANT_SUPER_ADMIN_KEY_RECOVERY_TOKEN_SHA256;
  const digest = parseRecoveryDigest(value);
  if (!digest) {
    console.warn("[super-admin-recovery] configuration:", value?.trim() ? "invalid-digest" : "missing-digest");
    return;
  }

  try {
    const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
    const { data, error } = await createSupabaseAdminClient()
      .rpc("super_admin_recovery_token_consumed", { p_token_digest: digest })
      .abortSignal(AbortSignal.timeout(3000));

    if (!error && typeof data === "boolean") {
      if (data) console.warn("[super-admin-recovery] configuration: consumed-token");
      else console.info("[super-admin-recovery] configuration: unconsumed-token");
      return;
    }
  } catch {
    // Keep the independent login path available if the diagnostic cannot run.
  }
  console.warn("[super-admin-recovery] configuration: check-unavailable");
}
