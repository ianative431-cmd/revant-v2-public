"use server";

import { hasRecentSuperAdminAuthMethod } from "@/server/auth/super-admin-proof";
import { recordSignal } from "@/server/security/signals";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminForMfa } from "@/server/auth/roles";
import { checkRateLimit } from "@/server/security/rate-limit";

export type Challenge = { error?: string; qr?: string; factorId?: string };
const unavailable = { error: "Vérification indisponible. Réessaie plus tard." };

export async function prepareFactor(): Promise<Challenge> {
  const actor = await requireAdminForMfa();
  if (!await checkRateLimit("admin-enroll:" + actor.id, 4, 900)) return unavailable;
  const db = await createSupabaseServerClient();
  const { data, error } = await db.auth.mfa.listFactors();
  if (error || data.all.some(f => f.status === "verified")) return unavailable;
  if (!await hasRecentSuperAdminAuthMethod(db, ["password", "otp", "magiclink", "oauth"], 600)) {
    return { error: "Reconnecte-toi puis lance la configuration dans les dix minutes." };
  }
  const enrollment = await db.auth.mfa.enroll({ factorType: "totp", issuer: "Revant" });
  if (enrollment.error) return unavailable;
  return { qr: enrollment.data.totp.qr_code, factorId: enrollment.data.id };
}

export async function verifyFactor(_: Challenge, form: FormData): Promise<Challenge> {
  const actor = await requireAdminForMfa();
  if (!await checkRateLimit("admin-mfa:" + actor.id, 5, 300)) {
    return { error: "Trop de tentatives. Réessaie dans cinq minutes." };
  }
  const code = form.get("code");
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return { error: "Saisis les six chiffres." };
  const db = await createSupabaseServerClient();
  const { data, error } = await db.auth.mfa.listFactors();
  if (error) return unavailable;
  const factor = data.all.find(f => f.id === form.get("factorId") && f.factor_type === "totp");
  if (!factor || (factor.status !== "verified" && data.all.some(f => f.status === "verified"))) {
    return unavailable;
  }
  if (factor.status !== "verified" &&
      !await hasRecentSuperAdminAuthMethod(db, ["password", "otp", "magiclink", "oauth"], 600)) {
    return { error: "Reconnecte-toi avant de terminer la configuration." };
  }
  const result = await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (result.error || result.data.user.id !== actor.id) {
    await recordSignal("mfa");
    return { error: "Code refusé. Vérifie le code actuel de ton application." };
  }
  redirect(form.get("purpose") === "emergency" ? "/admin/securite" : "/admin");
}
