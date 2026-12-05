"use server";

import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { isAccessScopeAllowed, resolveDeploymentMode } from "@/server/deployment-surface.mjs";
import { parseRecoveryDigest } from "@/server/auth/super-admin-recovery-config.mjs";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIdentifier, RATE_LIMIT_ERROR_MESSAGE } from "@/server/security/rate-limit";
import {
  createAccessKeySalt,
  digestSuperAdminAccessKey,
  isSuperAdminUser,
  normalizeAdminName,
  safeDigestEqual,
} from "@/server/auth/super-admin";

export type RecoveryState = { error: string | null };
const genericError = "Jeton invalide, identité non autorisée ou réinitialisation impossible.";
const validHexKey = (value: string) => /^[a-f0-9]{64}$/i.test(value);

export async function rotateSuperAdminAccessKey(
  _previous: RecoveryState,
  formData: FormData,
): Promise<RecoveryState> {
  void _previous;
  if (!isAccessScopeAllowed(resolveDeploymentMode(process.env.REVANT_DEPLOYMENT_MODE, process.env.NODE_ENV), "super_admin")) {
    return { error: genericError };
  }
  const recoveryToken = String(formData.get("recoveryToken") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim();
  const accessKey = String(formData.get("accessKey") ?? "");
  const confirmation = String(formData.get("accessKeyConfirmation") ?? "");

  if (!validHexKey(recoveryToken) || !validHexKey(accessKey) ||
      accessKey !== confirmation || username.length < 2 || username.length > 60) {
    return { error: "Vérifie le jeton, le nom et les deux champs de clé de 64 caractères." };
  }

  const suppliedTokenDigest = createHash("sha256").update(recoveryToken).digest("hex");
  const expectedTokenDigest = parseRecoveryDigest(process.env.REVANT_SUPER_ADMIN_KEY_RECOVERY_TOKEN_SHA256);
  if (!expectedTokenDigest || !safeDigestEqual(suppliedTokenDigest, expectedTokenDigest)) {
    return { error: genericError };
  }

  const ip = await getClientIdentifier();
  const checks = [
    checkRateLimit("super-admin-key-recovery:" + suppliedTokenDigest, 5, 900),
  ];
  if (ip !== "unknown") {
    checks.push(checkRateLimit("super-admin-key-recovery:ip:" + ip, 8, 900));
  }
  if (!(await Promise.all(checks)).every(Boolean)) {
    return { error: RATE_LIMIT_ERROR_MESSAGE };
  }

  const db = createSupabaseAdminClient();
  const normalizedUsername = normalizeAdminName(username);
  const { data: identities, error: identityError } = await db
    .from("super_admin_identities")
    .select("user_id")
    .eq("first_name_normalized", normalizedUsername)
    .eq("last_name_normalized", normalizeAdminName("Super Admin"))
    .limit(2);

  if (identityError || !identities || identities.length !== 1) {
    return { error: genericError };
  }
  const identity = identities[0];
  if (!identity || !(await isSuperAdminUser(identity.user_id))) {
    return { error: genericError };
  }
  const userId = identity.user_id;

  const proposedOperationId = randomUUID();
  const { data: claimedOperation, error: claimError } = await db.rpc(
    "claim_super_admin_key_recovery",
    {
      p_user_id: userId,
      p_operation_id: proposedOperationId,
      p_token_digest: suppliedTokenDigest,
    },
  );
  if (claimError || typeof claimedOperation !== "string") {
    if (claimError) console.error("[super-admin-recovery] claim RPC failed");
    return { error: genericError };
  }

  const { data: pendingRotation, error: pendingError } = await db
    .from("super_admin_key_rotation_pending")
    .select("operation_id,access_key_salt,access_key_digest,expires_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (pendingError) return { error: "Impossible de vérifier la réinitialisation en attente. Réessaie." };

  let salt = createAccessKeySalt();
  let keyDigest = digestSuperAdminAccessKey(accessKey, salt);
  if (pendingRotation && Date.parse(pendingRotation.expires_at) > Date.now()) {
    if (pendingRotation.operation_id !== claimedOperation ||
        !safeDigestEqual(
          digestSuperAdminAccessKey(accessKey, pendingRotation.access_key_salt),
          pendingRotation.access_key_digest,
        )) {
      return { error: "Une réinitialisation est déjà en cours. Réutilise exactement la même clé générée pendant cette tentative." };
    }
    salt = pendingRotation.access_key_salt;
    keyDigest = pendingRotation.access_key_digest;
  }

  const operationId = claimedOperation;
  const { data: rotationStarted, error: rotationError } = await db.rpc(
    "begin_super_admin_key_rotation",
    {
      p_user_id: userId,
      p_operation_id: operationId,
      p_access_key_salt: salt,
      p_access_key_digest: keyDigest,
      p_expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    },
  );
  if (rotationError || rotationStarted !== true) {
    return { error: "La préparation a échoué. Recommence avec la même clé avant l’expiration du jeton." };
  }

  const { error: authUpdateError } = await db.auth.admin.updateUserById(userId, {
    password: accessKey,
  });
  if (authUpdateError) {
    return { error: "Supabase Auth n’a pas confirmé la nouvelle clé. Réessaie avec exactement la même clé." };
  }

  const { data: finalized, error: finalizeError } = await db.rpc(
    "finalize_super_admin_key_recovery",
    {
      p_user_id: userId,
      p_operation_id: operationId,
      p_token_digest: suppliedTokenDigest,
    },
  );

  let completed = !finalizeError && finalized === true;
  if (!completed) {
    const [{ data: finalClaim }, { data: updatedIdentity }] = await Promise.all([
      db.from("super_admin_key_recovery_claims")
        .select("consumed_at")
        .eq("operation_id", operationId)
        .eq("user_id", userId)
        .maybeSingle(),
      db.from("super_admin_identities")
        .select("access_key_salt,access_key_digest")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
    completed = Boolean(finalClaim?.consumed_at && updatedIdentity && safeDigestEqual(
      digestSuperAdminAccessKey(accessKey, updatedIdentity.access_key_salt),
      updatedIdentity.access_key_digest,
    ));
  }
  if (!completed) {
    console.error("[super-admin-recovery] finalization not confirmed");
    return { error: "La clé Auth est prête, mais la validation finale reste en attente. Réessaie avec exactement le même jeton et la même clé." };
  }

  redirect("/revant-maitre?key-reset=1");
}
