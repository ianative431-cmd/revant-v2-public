import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseLoginClient } from "@/lib/supabase/server";
import { getSessionIdFromAccessToken } from "@/server/auth/admin-access";
import type { LoginResult } from "@/server/auth/admin-login-route";
import { adminDigest, manualIdentity } from "@/server/auth/manual-admin.mjs";
import { digestSuperAdminAccessKey, normalizeAdminName, safeDigestEqual } from "@/server/auth/super-admin";
import { checkRateLimitOrThrow, getClientIdentifier } from "@/server/security/rate-limit";

type Identity = {
  id: string;
  user_id: string;
  workspace_roles: string[] | null;
  access_key_salt: string;
  access_key_digest: string;
};

export async function loginTeamAdmin(form: FormData, signal: AbortSignal): Promise<LoginResult> {
  if (form.get("accessScope") !== "admin") return "invalid";
  const manual = manualIdentity(form);
  const username = normalizeAdminName(String(form.get("username") ?? ""));
  const key = form.get("accessKey");
  if (typeof key !== "string") return "invalid";
  if (!manual && (
    form.has("firstName") || form.has("lastName") ||
    username.length < 2 || username.length > 60 || username.startsWith("adm:") ||
    !/^[a-f0-9]{64}$/i.test(key)
  )) return "invalid";

  const login = manual?.login ?? username;
  const ip = await getClientIdentifier();
  const checks = [checkRateLimitOrThrow("admin-access-login:" + login, 5, 900, signal)];
  if (ip !== "unknown") checks.push(checkRateLimitOrThrow("admin-access-login:ip:" + ip, 10, 900, signal));
  if (!(await Promise.all(checks)).every(Boolean)) return "limit";

  const db = createSupabaseAdminClient(signal);
  // These access tables and RPCs are not in the generated database types yet.
  const access = db as unknown as SupabaseClient;
  const { data: rows, error } = await access.from("admin_access_identities")
    .select("id,user_id,workspace_roles,access_key_salt,access_key_digest")
    .eq("username_normalized", login)
    .eq("active", true)
    .limit(2)
    .overrideTypes<Identity[], { merge: false }>();
  if (error) return "unavailable";
  if (rows?.length !== 1) return "invalid";
  const identity = rows[0];
  const digest = manual
    ? await adminDigest(key, identity.access_key_salt)
    : digestSuperAdminAccessKey(key, identity.access_key_salt);
  if (!safeDigestEqual(digest, identity.access_key_digest)) return "invalid";

  signal.throwIfAborted();
  const uid = identity.user_id;
  const isMember = Boolean(manual && identity.workspace_roles?.includes("member"));
  const [roles, profile, auth] = await Promise.all([
    db.from("user_roles").select("role").eq("user_id", uid),
    db.from("profiles").select("is_suspended").eq("id", uid).maybeSingle(),
    db.auth.admin.getUserById(uid),
  ]);
  if (roles.error || profile.error || auth.error) return "unavailable";
  const assigned = roles.data.map((row) => row.role);
  if (assigned.includes("super_admin")) return "invalid";
  if (!isMember && !assigned.includes(manual ? "admin" : "associate")) return "invalid";
  const user = auth.data.user;
  const email = user?.email;
  if (profile.data?.is_suspended !== false || user?.id !== uid || !email || !user.email_confirmed_at)
    return "invalid";
  if (manual && (!user.app_metadata[isMember ? "revant_manual_member" : "revant_manual_admin"] ||
    !email.endsWith("@admin.revant.invalid"))) return "invalid";

  // Exchange the one-time token entirely on the server. Never retry this exchange automatically.
  const generated = await db.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = generated.data?.properties?.hashed_token;
  if (generated.error || !tokenHash) return generated.error?.status === 429 ? "limit" : "unavailable";
  const { supabase, commitSession } = await createSupabaseLoginClient(signal);
  const verified = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  const session = verified.data.session;
  if (verified.error || !session) return verified.error?.status === 429 ? "limit" : "unavailable";

  let committed = false;
  try {
    const sessionId = getSessionIdFromAccessToken(session.access_token);
    if (!sessionId || session.user.id !== uid) return "invalid";
    signal.throwIfAborted();
    const binding = manual
      ? await access.rpc(isMember ? "bind_workspace_member" : "bind_manual_administrator", {
          p_target: uid, p_session: sessionId, p_salt: identity.access_key_salt,
        })
      : await access.from("admin_access_sessions").insert({
          identity_id: identity.id, user_id: uid, session_id: sessionId,
          expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        });
    if (binding.error) return "unavailable";
    commitSession();
    committed = true;
    return "ok";
  } finally {
    // A failed attempt must never sign out another device or a previous browser session.
    if (!committed && !signal.aborted) await db.auth.admin.signOut(session.access_token, "local");
  }
}
