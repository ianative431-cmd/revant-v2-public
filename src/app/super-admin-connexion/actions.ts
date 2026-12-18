import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionIdFromAccessToken } from "@/server/auth/admin-access";
import { isSuperAdminUser, safeDigestEqual } from "@/server/auth/super-admin";
import { issueOwnerProof } from "@/server/auth/owner-session";
import { loadOwner, ownerSurface, ownerLimit, credentialVersion } from "@/server/auth/owner";
import { ownerPassword, readOwnerCredentials } from "@/server/auth/owner-credentials.mjs";

export type State = { error: string | null };

export async function loginOwner(form: FormData, signal: AbortSignal) {
  const values = readOwnerCredentials(form);
  if (!ownerSurface() || !values) return "invalid";
  if (!(await ownerLimit("login", signal))) return "limit";
  const owner = await loadOwner(signal);
  if (!owner || typeof owner.version !== "string" || !/^([a-f0-9]{48})\.[a-f0-9]{64}$/.test(owner.version))
    return "invalid";
  const [salt, verifier] = owner.version.split(".");
  const password = (await ownerPassword(values, salt)) as string;
  if (!safeDigestEqual(credentialVersion(salt, password).split(".")[1], verifier)) return "invalid";
  const supabase = await createSupabaseServerClient(signal);
  const { data, error } = await supabase.auth.signInWithPassword({ email: owner.email, password });
  if (error || !data.session) return error?.status === 429 ? "limit" : "unavailable";
  const sid = getSessionIdFromAccessToken(data.session.access_token);
  if (
    !sid ||
    data.user?.id !== owner.uid ||
    data.user.app_metadata.revant_owner !== owner.version ||
    !(await isSuperAdminUser(owner.uid, signal))
  ) {
    await supabase.auth.signOut({ scope: "local" });
    return "invalid";
  }
  signal.throwIfAborted();
  await issueOwnerProof(owner.uid, sid, owner.version);
  return "ok";
}
