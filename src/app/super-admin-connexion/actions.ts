"use server";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionIdFromAccessToken } from "@/server/auth/admin-access";
import { isSuperAdminUser, safeDigestEqual } from "@/server/auth/super-admin";
import { issueOwnerProof } from "@/server/auth/owner-session";
import { loadOwner, ownerSurface, ownerLimit, credentialVersion } from "@/server/auth/owner";
import { ownerPassword, readOwnerCredentials } from "@/server/auth/owner-credentials.mjs";
import { RATE_LIMIT_ERROR_MESSAGE } from "@/server/security/rate-limit";

export type State = { error: string | null };
export async function loginOwner(_: State, form: FormData): Promise<State> {
  const refused = { error: "Nom, prénom ou clé incorrects. Vérifie tes informations." };
  const values = readOwnerCredentials(form);
  if (!ownerSurface() || !values) return refused;
  try {
    if (!(await ownerLimit("login"))) return { error: RATE_LIMIT_ERROR_MESSAGE };
    const owner = await loadOwner();
    if (!owner || typeof owner.version !== "string" || !/^([a-f0-9]{48})\.[a-f0-9]{64}$/.test(owner.version))
      return refused;
    const [salt, verifier] = owner.version.split(".");
    const password = (await ownerPassword(values, salt)) as string;
    if (!safeDigestEqual(credentialVersion(salt, password).split(".")[1], verifier)) return refused;
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email: owner.email, password });
    if (error || !data.session) return refused;
    const sid = getSessionIdFromAccessToken(data.session.access_token);
    if (
      !sid ||
      data.user?.id !== owner.uid ||
      data.user.app_metadata.revant_owner !== owner.version ||
      !(await isSuperAdminUser(owner.uid))
    ) {
      await supabase.auth.signOut({ scope: "local" });
      return refused;
    }
    await issueOwnerProof(owner.uid, sid, owner.version);
  } catch {
    return { error: "Connexion indisponible. Réessaie dans un instant." };
  }
  redirect("/admin");
}
