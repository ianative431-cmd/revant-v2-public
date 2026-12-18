"use server";
import { createClient, type VerifyOtpParams } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ownerLimit, ownerSurface, loadOwner, credentialVersion } from "@/server/auth/owner";
import { createAccessKeySalt } from "@/server/auth/super-admin";
import { readOwnerCredentials, ownerPassword, recoveryInput } from "@/server/auth/owner-credentials.mjs";
import { checkRateLimit, RATE_LIMIT_ERROR_MESSAGE } from "@/server/security/rate-limit";
import type { State } from "../actions";

// Separate anonymous client. No recovery session or token is written to the browser.
function verificationClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.SUPABASE_ANON_KEY)!,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
}
type Mail = State & { sent: boolean };
export async function requestVerification(previous: Mail): Promise<Mail> {
  const failure = {
    error: "Envoi indisponible. Réessaie dans quelques minutes.",
    sent: previous.sent === true,
  };
  try {
    if (!ownerSurface() || !(await ownerLimit("mail"))) return failure;
    const owner = await loadOwner();
    if (!owner || owner.version !== undefined) return failure;
    if (!(await checkRateLimit("owner-mail:" + owner.uid, 1, 90)))
      return { ...failure, error: "Patiente 90 secondes avant un nouvel envoi." };
    const { error } = await verificationClient().auth.resetPasswordForEmail(owner.email);
    if (error?.status === 429)
      return {
        ...failure,
        error:
          "Limite d’envoi atteinte. Utilise le dernier e-mail reçu. Si le lien est expiré, attends une heure avant de réessayer.",
      };
    if (error) return failure;
    return { sent: true, error: null };
  } catch {
    return failure;
  }
}

export async function activate(_: State, form: FormData): Promise<State> {
  const failure = {
    error: "Activation non confirmée. Si le lien a déjà été validé, demande un autre message.",
  };
  try {
    if (!ownerSurface() || !(await ownerLimit("activation"))) return { error: RATE_LIMIT_ERROR_MESSAGE };
    const values = readOwnerCredentials(form);
    if (!values) return { error: "Vérifie ton nom, ton prénom et ta clé de 24 à 128 caractères." };
    const owner = await loadOwner();
    if (!owner || owner.version !== undefined) return failure;
    const input = recoveryInput(form.get("proof"), process.env.NEXT_PUBLIC_SUPABASE_URL, owner.email);
    if (!input)
      return {
        error:
          "Lien non reconnu. Dans Gmail, maintiens le doigt sur « Reset password » et copie l’adresse du lien sans l’ouvrir. N’utilise pas l’adresse affichée après ouverture.",
      };
    const client = verificationClient();
    const { data, error } = await client.auth.verifyOtp(input as VerifyOtpParams);
    if (error?.status === 429) return { error: RATE_LIMIT_ERROR_MESSAGE };
    if (error)
      return {
        error:
          error.status && error.status >= 500
            ? "Service de vérification indisponible. Réessaie dans quelques minutes."
            : "Lien ou code invalide, expiré ou déjà utilisé. Vérifie que tu as copié le dernier message reçu.",
      };
    if (
      !data.session ||
      data.user?.id !== owner.uid ||
      data.user.email !== owner.email ||
      !data.user.email_confirmed_at ||
      data.user.app_metadata.revant_owner !== undefined
    )
      return failure;
    const salt = createAccessKeySalt();
    const password = (await ownerPassword(values, salt)) as string;
    const version = credentialVersion(salt, password);
    const current = await loadOwner();
    if (
      !current ||
      current.uid !== owner.uid ||
      current.email !== owner.email ||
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
    await client.auth.signOut({ scope: "global" }).catch(() => {});
  } catch {
    return failure;
  }
  redirect("/revant-maitre");
}
