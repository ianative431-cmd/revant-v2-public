import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isAccessScopeAllowed, resolveDeploymentMode } from "@/server/deployment-surface.mjs";
import { checkRateLimit, getClientIdentifier } from "@/server/security/rate-limit";

export function ownerSurface() {
  return isAccessScopeAllowed(
    resolveDeploymentMode(process.env.REVANT_DEPLOYMENT_MODE, process.env.NODE_ENV),
    "super_admin",
  );
}

export async function ownerLimit(action: string, signal?: AbortSignal) {
  const ip = await getClientIdentifier();
  const checks = [checkRateLimit("owner:" + action, 20, 900, signal)];
  if (ip !== "unknown") checks.push(checkRateLimit("owner:" + action + ":" + ip, 5, 900, signal));
  return (await Promise.all(checks)).every(Boolean);
}

// Never choose a target account from a request parameter or a user's editable metadata.
export async function loadOwner(signal?: AbortSignal) {
  if (!ownerSurface()) return null;
  const db = createSupabaseAdminClient(signal);
  const { data: roles, error } = await db
    .from("user_roles")
    .select("user_id")
    .eq("role", "super_admin")
    .limit(2);
  if (error || roles?.length !== 1) return null;
  const uid = roles[0].user_id;
  const [auth, profile, identity] = await Promise.all([
    db.auth.admin.getUserById(uid),
    db.from("profiles").select("is_suspended").eq("id", uid).maybeSingle(),
    db.from("super_admin_identities").select("user_id").eq("user_id", uid).maybeSingle(),
  ]);
  const user = auth.data.user;
  if (
    auth.error ||
    user?.id !== uid ||
    !user.email ||
    !user.email_confirmed_at ||
    profile.error ||
    !profile.data ||
    profile.data.is_suspended ||
    identity.error ||
    !identity.data
  )
    return null;
  if (user.banned_until && Date.parse(user.banned_until) > Date.now()) return null;
  const linked = user.identities?.filter((item) => item.provider === "google") ?? [];
  const googleId = linked.length === 1 ? (linked[0].identity_data?.sub ?? linked[0].id) : null;
  return {
    uid,
    email: user.email,
    googleId: typeof googleId === "string" ? googleId : null,
    version: user.app_metadata.revant_owner as unknown,
  };
}

export function credentialVersion(salt: string, password: string) {
  return (
    salt +
    "." +
    createHash("sha256")
      .update("revant-owner-verifier-v1:" + password)
      .digest("hex")
  );
}
