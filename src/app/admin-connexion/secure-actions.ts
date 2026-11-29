"use server";

import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIdentifier, RATE_LIMIT_ERROR_MESSAGE } from "@/server/security/rate-limit";
import {
  createAccessKeySalt, digestSuperAdminAccessKey, normalizeAdminName, safeDigestEqual,
} from "@/server/auth/super-admin";

export type SecureAdminState = { error: string | null; success?: boolean };
const genericError = "Identifiants incorrects ou accès non autorisé.";
const validName = (v: string) => v.trim().length >= 2 && v.trim().length <= 60;
const validKey = (v: string) => /^[a-f0-9]{64}$/i.test(v);

async function checkLimits(prefix: string, userOrEmail: string, perUser: number, ipLimit: number, windowSeconds: number) {
  const ip = await getClientIdentifier();
  const checks = [checkRateLimit(prefix + ":" + userOrEmail, perUser, windowSeconds)];
  if (ip !== "unknown") checks.push(checkRateLimit(prefix + ":ip:" + ip, ipLimit, windowSeconds));
  return (await Promise.all(checks)).every(Boolean);
}

export async function requestInitialSuperAdminEmail(_prev: SecureAdminState, formData: FormData): Promise<SecureAdminState> {
  void _prev; void formData;
  return { error: "L’initialisation par e-mail est désactivée. Utilise le jeton privé à usage unique." };
}

export async function continueInitialSuperAdminBootstrap(_prev: SecureAdminState, formData: FormData): Promise<SecureAdminState> {
  void _prev; void formData;
  return { error: "L’ancien parcours de validation e-mail est désactivé." };
}

export async function beginBootstrapTotpEnrollment() {
  return { error: "L’enrôlement TOTP n’est pas utilisé pour le Super Admin.", factorId: undefined, qrCode: null, secret: null, alreadyVerified: false };
}

export async function verifyBootstrapTotpEnrollment(_prev: SecureAdminState, formData: FormData): Promise<SecureAdminState> {
  void _prev; void formData;
  return { error: "L’enrôlement TOTP est désactivé pour le Super Admin." };
}

export async function configureInitialSuperAdminIdentity(_prev: SecureAdminState, formData: FormData): Promise<SecureAdminState> {
  const bootstrapToken = String(formData.get("bootstrapToken") ?? "");
  const username = String(formData.get("username") ?? "").trim();
  const key = String(formData.get("accessKey") ?? "");
  const confirmation = String(formData.get("accessKeyConfirmation") ?? "");
  if (!(await checkLimits("super-admin-bootstrap-token", "initial-setup", 5, 8, 900))) {
    return { error: RATE_LIMIT_ERROR_MESSAGE };
  }
  const expectedTokenDigest = process.env.REVANT_SUPER_ADMIN_BOOTSTRAP_TOKEN_SHA256 ?? "";
  const suppliedTokenDigest = createHash("sha256").update(bootstrapToken).digest("hex");

  if (!validKey(bootstrapToken) || !/^[a-f0-9]{64}$/i.test(expectedTokenDigest) ||
      !safeDigestEqual(suppliedTokenDigest, expectedTokenDigest)) {
    return { error: genericError };
  }
  if (!validName(username) || !validKey(key) || key !== confirmation) {
    return { error: "Vérifie le nom, la clé de 64 caractères et sa confirmation." };
  }

  const db = createSupabaseAdminClient();
  const { data: roleRows, error: roleError } = await db.from("user_roles")
    .select("user_id").eq("role", "super_admin").limit(2);
  if (roleError || !roleRows || roleRows.length !== 1) return { error: genericError };
  const roleRow = roleRows[0];
  if (!roleRow) return { error: genericError };
  const userId = roleRow.user_id;
  const { data: authUser, error: authReadError } = await db.auth.admin.getUserById(userId);
  if (authReadError || !authUser.user) return { error: genericError };

  const { count, error: countError } = await db.from("super_admin_identities")
    .select("user_id", { count: "exact", head: true });
  if (countError) return { error: "Impossible de vérifier le registre Super Admin. Réessaie." };
  if ((count ?? 0) > 0) return { error: "La configuration personnelle est déjà terminée." };

  // The database permanently binds the one-time bootstrap token to this existing Super Admin account.
  const { data: tokenClaimed, error: tokenClaimError } = await db.rpc("claim_super_admin_bootstrap_token", {
    p_user_id: userId,
  });
  if (tokenClaimError || tokenClaimed !== true) return { error: genericError };

  const { data: bootstrapClaimed, error: bootstrapClaimError } = await db.rpc("claim_super_admin_bootstrap", {
    p_user_id: userId,
    p_expires_at: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
  });
  if (bootstrapClaimError || bootstrapClaimed !== true) {
    return { error: "L’initialisation est déjà réservée. Réessaie dans quelques instants." };
  }

  const { data: pending, error: pendingReadError } = await db.from("super_admin_bootstrap_pending")
    .select("operation_id,first_name_normalized,access_key_salt,access_key_digest,expires_at")
    .eq("user_id", userId).maybeSingle();
  if (pendingReadError) return { error: "Impossible de vérifier la configuration en attente." };

  let operationId: string;
  if (pending && Date.parse(pending.expires_at) > Date.now()) {
    if (pending.first_name_normalized !== normalizeAdminName(username) ||
        !safeDigestEqual(digestSuperAdminAccessKey(key, pending.access_key_salt), pending.access_key_digest)) {
      return { error: "Une initialisation est déjà en cours avec un autre nom ou une autre clé. Reprends avec les mêmes informations." };
    }
    operationId = pending.operation_id;
  } else {
    operationId = randomUUID();
    const salt = createAccessKeySalt();
    const placeholderDeviceDigest = createHash("sha256").update(randomBytes(32)).digest("hex");
    const { data: started, error: beginError } = await db.rpc("begin_super_admin_bootstrap", {
      p_user_id: userId,
      p_operation_id: operationId,
      p_first_name: username,
      p_first_name_normalized: normalizeAdminName(username),
      p_access_key_salt: salt,
      p_access_key_digest: digestSuperAdminAccessKey(key, salt),
      p_device_name: "Connexion sans appareil approuvé",
      p_device_token_digest: placeholderDeviceDigest,
      p_expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    });
    if (beginError || started !== true) {
      return { error: "La préparation sécurisée a échoué. Réessaie avec les mêmes informations." };
    }
  }

  // Supabase Auth remains the authentication authority; the personal key is its password.
  const { error: authUpdateError } = await db.auth.admin.updateUserById(userId, { password: key });
  if (authUpdateError) {
    return { error: "Supabase Auth n’a pas confirmé la clé. Réessaie avec exactement la même clé avant l’expiration." };
  }

  const { data: finalized, error: finalizeError } = await db.rpc("finalize_super_admin_bootstrap_without_device", {
    p_user_id: userId,
    p_operation_id: operationId,
  });
  let completed = !finalizeError && finalized === true;
  if (!completed) {
    const { data: identity } = await db.from("super_admin_identities")
      .select("access_key_salt,access_key_digest").eq("user_id", userId).maybeSingle();
    completed = Boolean(identity && safeDigestEqual(
      digestSuperAdminAccessKey(key, identity.access_key_salt), identity.access_key_digest
    ));
  }
  if (!completed) {
    return { error: "La clé Auth est prête, mais la finalisation de l’identité reste en attente. Réessaie avec exactement le même nom et la même clé." };
  }

  redirect("/admin-connexion?configured=1");
}

export async function requestSuperAdminKeyRecovery(_prev: SecureAdminState, formData: FormData): Promise<SecureAdminState> {
  void _prev; void formData;
  return { error: "La récupération par e-mail est désactivée. Une procédure de réinitialisation administrative séparée sera nécessaire." };
}

export async function verifySuperAdminRecoveryMfa(_prev: SecureAdminState, formData: FormData): Promise<SecureAdminState> {
  void _prev; void formData;
  return { error: "La récupération TOTP/e-mail est désactivée." };
}

export async function rotateSuperAdminAccessKey(_prev: SecureAdminState, formData: FormData): Promise<SecureAdminState> {
  void _prev; void formData;
  return { error: "La rotation via récupération e-mail/TOTP est désactivée." };
}
