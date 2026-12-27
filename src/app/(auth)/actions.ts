"use server";

import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getRequiredConsentVersions } from "@/server/legal/consent";
import {
  checkRateLimit,
  getClientIdentifier,
  RATE_LIMIT_ERROR_MESSAGE,
} from "@/server/security/rate-limit";

export type AuthActionState = { error: string | null; success?: boolean };

// --- Validation serveur (jamais seulement côté formulaire) ---

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

function isValidPassword(value: string): boolean {
  return value.length >= 8 && value.length <= 128;
}

// Numéro Niger : +227 suivi de 8 chiffres.
function isValidNigerPhone(value: string): boolean {
  return /^\+227\d{8}$/.test(value);
}

/**
 * Construit l'enregistrement de consentement légal à attacher au compte,
 * et vérifie côté serveur que les cases requises ont bien été cochées.
 * Ne fait jamais confiance à un simple état désactivé du bouton côté
 * frontend (voir SECURITY.md).
 */
function buildLegalConsentOrError(formData: FormData) {
  const acceptedCgu = formData.get("acceptCgu") === "on";
  const acceptedConfidentialite = formData.get("acceptConfidentialite") === "on";

  if (!acceptedCgu || !acceptedConfidentialite) {
    return {
      error:
        "Tu dois accepter les Conditions Générales d'Utilisation et la Politique de confidentialité pour créer un compte.",
    } as const;
  }

  return {
    error: null,
    legal_consent: {
      versions: getRequiredConsentVersions(),
      consentedAt: new Date().toISOString(),
      consentType: "inscription" as const,
    },
  } as const;
}

// --- Inscription / connexion par e-mail ---

export async function signUpWithEmail(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!isValidEmail(email)) {
    return { error: "Adresse e-mail invalide." };
  }
  if (!isValidPassword(password)) {
    return { error: "Le mot de passe doit contenir au moins 8 caractères." };
  }

  const ip = await getClientIdentifier();
  const checks = [checkRateLimit(`signup:email:${email.toLowerCase()}`, 5, 3600)];
  if (ip !== "unknown") checks.push(checkRateLimit(`signup:ip:${ip}`, 15, 3600));
  const allowed = await Promise.all(checks);
  if (allowed.some((isAllowed) => !isAllowed)) {
    return { error: RATE_LIMIT_ERROR_MESSAGE };
  }

  const consentResult = buildLegalConsentOrError(formData);
  if (consentResult.error) return { error: consentResult.error };

  const supabase = await createSupabaseServerClient();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://revant-v2-ui-premium.onrender.com").replace(/\/+$/, "");
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { legal_consent: consentResult.legal_consent },
      emailRedirectTo: `${siteUrl}/auth/callback?next=%2Fcompte${formData.get("intent")==="sell"?"%2Fboutique":""}`,
    },
  });

  if (error) {
    // Message générique : jamais le détail technique renvoyé par Supabase
    // au client (voir SECURITY.md, règle "erreurs serveur").
    return { error: "Impossible de créer le compte. Réessaie plus tard." };
  }

  if (!data.session) return { error: null, success: true };
  redirect(afterLogin(formData));
}

function afterLogin(form: FormData) {
  switch (form.get("intent")) {
    case "alerts": return "/compte/notifications";
    case "sell": return "/compte/boutique";
    case "delete": return "/compte/suppression";
    default: return "/compte";
  }
}

export async function signInWithEmail(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!isValidEmail(email) || password.length === 0) {
    return { error: "Identifiants invalides." };
  }

  const ip = await getClientIdentifier();
  const checks = [checkRateLimit(`signin:email:${email.toLowerCase()}`, 10, 900)];
  if (ip !== "unknown") checks.push(checkRateLimit(`signin:ip:${ip}`, 30, 900));
  const allowed = await Promise.all(checks);
  if (allowed.some((isAllowed) => !isAllowed)) {
    return { error: RATE_LIMIT_ERROR_MESSAGE };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: "E-mail ou mot de passe incorrect." };
  }

  redirect(afterLogin(formData));
}

// --- Connexion / inscription par téléphone (Niger, +227) via Supabase Auth (SMS piloté par Twilio, configuré côté Supabase) ---

export async function sendPhoneOtp(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const phone = String(formData.get("phone") ?? "").trim();
  const mode = String(formData.get("mode") ?? "connexion");
  if (mode !== "connexion" && mode !== "inscription") return { error: "Mode de connexion invalide." };

  if (!isValidNigerPhone(phone)) {
    return { error: "Numéro invalide. Format attendu : +227XXXXXXXX." };
  }

  // Fenêtre courte et seuil bas : chaque SMS envoyé a un coût réel
  // (Twilio), contrairement aux autres limites de cette page.
  const ip = await getClientIdentifier();
  const checks = [checkRateLimit(`sms:phone:${phone}`, 3, 600)];
  if (ip !== "unknown") checks.push(checkRateLimit(`sms:ip:${ip}`, 8, 600));
  const allowed = await Promise.all(checks);
  if (allowed.some((isAllowed) => !isAllowed)) {
    return { error: RATE_LIMIT_ERROR_MESSAGE };
  }

  const supabase = await createSupabaseServerClient();

  if (mode === "inscription") {
    const consentResult = buildLegalConsentOrError(formData);
    if (consentResult.error) return { error: consentResult.error };

    const { error } = await supabase.auth.signInWithOtp({
      phone,
      options: { data: { legal_consent: consentResult.legal_consent } },
    });
    if (error) return { error: "Impossible d'envoyer le code. Réessaie plus tard." };
    return { error: null };
  }

  const { error } = await supabase.auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: false },
  });
  if (error) {
    return { error: "Impossible d'envoyer le code. Réessaie plus tard." };
  }

  return { error: null };
}

// Demande vendeur : n'accorde aucun accès. La possession du numéro est prouvée
// ensuite par le code SMS de la connexion, après approbation.
export async function requestSellerSignup(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const phone = String(formData.get("phone") ?? "").trim();
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  if (!isValidNigerPhone(phone)) return { error: "Numéro invalide. Format attendu : +227XXXXXXXX." };
  if (!firstName || !lastName || firstName.length > 60 || lastName.length > 60) {
    return { error: "Indique ton prénom et ton nom." };
  }
  const consent = buildLegalConsentOrError(formData);
  if (consent.error) return { error: consent.error };

  const ip = await getClientIdentifier();
  const checks = [checkRateLimit(`seller-request:phone:${phone}`, 3, 3600)];
  if (ip !== "unknown") checks.push(checkRateLimit(`seller-request:ip:${ip}`, 8, 3600));
  if ((await Promise.all(checks)).some((ok) => !ok)) return { error: RATE_LIMIT_ERROR_MESSAGE };

  const { error } = await (createSupabaseAdminClient() as unknown as SupabaseClient)
    .from("seller_signup_requests")
    .insert({ phone, first_name: firstName, last_name: lastName, legal_consent: consent.legal_consent });
  // 23505 : une demande existe déjà. Même réponse pour ne pas révéler les numéros inscrits.
  if (error && error.code !== "23505") return { error: "Impossible d'enregistrer la demande. Réessaie plus tard." };
  return { error: null, success: true };
}

export async function verifyPhoneOtp(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const phone = String(formData.get("phone") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim();

  if (!isValidNigerPhone(phone) || !/^\d{4,8}$/.test(code)) {
    return { error: "Code invalide." };
  }

  // Protection anti-bruteforce du code à 4-8 chiffres : seuil bas,
  // par numéro ciblé (pas seulement par IP, qui peut être partagée
  // sur un réseau mobile).
  const allowedByPhone = await checkRateLimit(`otp-verify:phone:${phone}`, 8, 600);
  if (!allowedByPhone) {
    return { error: RATE_LIMIT_ERROR_MESSAGE };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    phone,
    token: code,
    type: "sms",
  });

  if (error) {
    return { error: "Code incorrect ou expiré." };
  }

  redirect(afterLogin(formData));
}


export async function requestPasswordReset(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!isValidEmail(email)) return { error: "Adresse e-mail invalide." };

  const ip = await getClientIdentifier();
  const checks = [checkRateLimit(`password-reset:email:${email}`, 3, 3600)];
  if (ip !== "unknown") checks.push(checkRateLimit(`password-reset:ip:${ip}`, 10, 3600));
  const allowed = await Promise.all(checks);
  if (allowed.some((isAllowed) => !isAllowed)) return { error: RATE_LIMIT_ERROR_MESSAGE };

  const supabase = await createSupabaseServerClient();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://revant-v2-ui-premium.onrender.com").replace(/\/+$/, "");
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/auth/callback?next=%2Freinitialiser-mot-de-passe`,
  });
  if (error) return { error: "Le service de réinitialisation est temporairement indisponible." };

  // Réponse identique que le compte existe ou non : ne pas révéler les comptes inscrits.
  return { error: null, success: true };
}

export async function updatePassword(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("confirmation") ?? "");
  if (!isValidPassword(password)) {
    return { error: "Le mot de passe doit contenir entre 8 et 128 caractères." };
  }
  if (password !== confirmation) return { error: "Les deux mots de passe ne correspondent pas." };

  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return { error: "Le lien de réinitialisation est invalide ou a expiré. Demande un nouveau lien." };

  // The Super Admin key is also the Supabase Auth password. A generic reset would
  // desynchronize it from super_admin_identities.access_key_digest and lock out the account.
  // Fail closed if the identity registry cannot be checked.
  const adminDb = createSupabaseAdminClient();
  const { data: superAdminIdentity, error: identityError } = await adminDb
    .from("super_admin_identities")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (identityError) return { error: "Impossible de vérifier le statut du compte. Réessaie plus tard." };
  if (superAdminIdentity) {
    return { error: "La réinitialisation classique est désactivée pour le Super Admin afin de protéger sa clé de connexion. N’effectue pas de changement depuis ce formulaire." };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: "Impossible de modifier le mot de passe. Demande un nouveau lien et réessaie." };

  await supabase.auth.signOut();
  redirect("/connexion?password=updated");
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}
