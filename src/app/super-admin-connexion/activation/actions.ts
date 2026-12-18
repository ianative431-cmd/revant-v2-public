"use server";
import { redirect } from "next/navigation";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ownerLimit, ownerSurface, loadOwner, credentialVersion } from "@/server/auth/owner";
import { createAccessKeySalt } from "@/server/auth/super-admin";
import { readOwnerCredentials, ownerPassword } from "@/server/auth/owner-credentials.mjs";
import { RATE_LIMIT_ERROR_MESSAGE } from "@/server/security/rate-limit";
import { hasEnrollment, clearEnrollment } from "@/server/auth/owner-google";
import type { State } from "../actions";
export async function activate(_: State, form: FormData): Promise<State> {
  const failure = { error: "Activation non confirmée. Relance la vérification Google." };
  try {
    if (!ownerSurface() || !(await ownerLimit("activation"))) return { error: RATE_LIMIT_ERROR_MESSAGE };
    const owner = await loadOwner();
    if (!owner || !(await hasEnrollment(owner))) return failure;
    const values = readOwnerCredentials(form);
    if (!values) return { error: "Vérifie ton nom, ton prénom et ta clé de 24 à 128 caractères." };
    const salt = createAccessKeySalt();
    const password = (await ownerPassword(values, salt)) as string;
    const version = credentialVersion(salt, password);
    const current = await loadOwner();
    if (
      !current ||
      current.uid !== owner.uid ||
      current.email !== owner.email ||
      current.googleId !== owner.googleId ||
      !(await hasEnrollment(current)) ||
      current.version !== undefined
    )
      return failure;
    // Only after verified ownership. Set password and the one-time migration marker together.
    const db = createSupabaseAdminClient();
    const updated = await db.auth.admin.updateUserById(owner.uid, {
      password,
      app_metadata: { revant_owner: version },
    });
    if (updated.error || updated.data.user?.app_metadata.revant_owner !== version) return failure;
    await clearEnrollment();
  } catch {
    return failure;
  }
  redirect("/revant-maitre");
}
