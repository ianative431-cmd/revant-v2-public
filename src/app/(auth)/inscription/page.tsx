"use client";
import {useSearchParams} from "next/navigation";

import { useActionState, useState } from "react";
import Link from "next/link";
import { signUpWithEmail, requestSellerSignup, sendPhoneOtp, verifyPhoneOtp } from "../actions";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";

function LegalSummaryAndConsent() {
  return (
    <div className="bg-[var(--brand-bg)] rounded-xl p-3 mb-3">
      <p className="text-xs text-[var(--brand-muted)] mb-2">
        En créant un compte, tu acceptes les conditions générales et la politique de confidentialité.
        Les paiements en ligne, le séquestre et les versements automatisés ne sont pas encore activés.
        La commission prévue de 0,5 % ne s&apos;appliquera qu&apos;après l&apos;activation du paiement intégré.
      </p>
      <label className="flex items-start gap-2 text-xs mb-1">
        <input type="checkbox" name="acceptCgu" required className="mt-0.5" />
        <span>
          J&apos;accepte les{" "}
          <Link href="/legal/cgu" target="_blank" className="underline">
            Conditions Générales d&apos;Utilisation
          </Link>
        </span>
      </label>
      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" name="acceptConfidentialite" required className="mt-0.5" />
        <span>
          J&apos;accepte la{" "}
          <Link href="/legal/confidentialite" target="_blank" className="underline">
            Politique de confidentialité
          </Link>
        </span>
      </label>
    </div>
  );
}

export default function InscriptionPage() {
  const seller=useSearchParams().get("intent")==="sell";
  const [mode, setMode] = useState<"email" | "phone">("email");

  return (
    <div>
      <h1 className="text-xl font-bold mb-1">Créer un compte</h1>
      <p className="text-sm text-[var(--brand-muted)] mb-4">
        {seller?"Crée ton compte pour ouvrir ta boutique.":"Rejoins Revant — seconde vie, nouvelle valeur."}
      </p>
      <div data-social-login="">
      <GoogleSignInButton nextPath={seller?"/compte/boutique":"/compte"} />
      <p className="my-4 text-center text-xs text-[var(--brand-muted)]">ou inscris-toi avec</p>
      </div>

      <div className="flex gap-2 mb-6">
        <button
          type="button"
          onClick={() => setMode("email")}
          className={`flex-1 py-2 rounded-full text-sm font-medium ${
            mode === "email" ? "bg-brand-accent text-white" : "bg-[var(--brand-bg)] border border-[var(--brand-border)]"
          }`}
        >
          E-mail
        </button>
        <button
          type="button"
          onClick={() => setMode("phone")}
          className={`flex-1 py-2 rounded-full text-sm font-medium ${
            mode === "phone" ? "bg-brand-accent text-white" : "bg-[var(--brand-bg)] border border-[var(--brand-border)]"
          }`}
        >
          Téléphone
        </button>
      </div>

      {mode === "email" ? <EmailSignupForm /> : seller ? <SellerPhoneRequestForm /> : <PhoneSignupForm />}

      <p className="text-sm text-[var(--brand-muted)] mt-6 text-center">
        Déjà un compte ?{" "}
        <Link href={seller?"/connexion?intent=sell":"/connexion"} className="text-brand-accent font-medium underline">
          Connecte-toi
        </Link>
      </p>
    </div>
  );
}

function EmailSignupForm() {
  const seller=useSearchParams().get("intent")==="sell";
  const [state, formAction, pending] = useActionState(signUpWithEmail, { error: null });
  const [showPassword, setShowPassword] = useState(false);

  if (state.success) {
    return (
      <div className="flex flex-col gap-3 text-sm" role="status">
        <p>Si ton inscription est éligible, un e-mail de confirmation a été envoyé. Vérifie ta boîte de réception et les courriers indésirables.</p>
        <p className="text-[var(--brand-muted)]">Après avoir confirmé ton adresse, reviens dans Revant et connecte-toi avec ton e-mail et ton mot de passe.</p>
        <Link href={seller?"/connexion?intent=sell":"/connexion"} className="bg-brand-accent text-white rounded-full py-3 text-center font-medium">Se connecter</Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {seller&&<input type="hidden" name="intent" value="sell"/>}
      <input
        name="email"
        type="email"
        required
        maxLength={254}
        placeholder="E-mail"
        className="border border-[var(--brand-border)] bg-[var(--brand-bg)] text-brand-text rounded-xl px-4 py-3 text-sm"
      />
      <div className="relative">
        <input
          name="password"
          type={showPassword ? "text" : "password"}
          required
          minLength={8}
          maxLength={128}
          placeholder="Mot de passe (8 caractères min.)"
          className="w-full border border-[var(--brand-border)] bg-[var(--brand-bg)] text-brand-text rounded-xl px-4 py-3 pr-20 text-sm"
        />
        <button
          type="button"
          aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          aria-pressed={showPassword}
          onClick={() => setShowPassword((visible) => !visible)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium underline text-[var(--brand-muted)]"
        >
          {showPassword ? "Masquer" : "Afficher"}
        </button>
      </div>
      <LegalSummaryAndConsent />
      {state.error && <p className="text-red-600 text-sm">{state.error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="bg-brand-accent text-white rounded-full py-3 text-sm font-medium disabled:opacity-50"
      >
        {pending ? "Création..." : "Créer mon compte"}
      </button>
    </form>
  );
}

function PhoneSignupForm() {
  const seller=useSearchParams().get("intent")==="sell";
  const [otpSent, setOtpSent] = useState(false);
  const [phone, setPhone] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [verifyState, verifyAction, verifyPending] = useActionState(verifyPhoneOtp, {
    error: null,
  });

  async function handleSend(formData: FormData) {
    setSending(true);
    setSendError(null);
    try {
      const result = await sendPhoneOtp({ error: null }, formData);
      if (result.error) {
        setSendError(result.error);
        return;
      }
      setPhone(String(formData.get("phone") ?? "").trim());
      setOtpSent(true);
    } catch {
      setSendError("Impossible d’envoyer le code. Réessaie plus tard.");
    } finally {
      setSending(false);
    }
  }

  if (!otpSent) {
    return (
      <form action={handleSend} className="flex flex-col gap-3">
        <input type="hidden" name="mode" value="inscription" />
        <input
          name="phone"
          type="tel"
          required
          placeholder="+22790000000"
          className="border border-[var(--brand-border)] bg-[var(--brand-bg)] text-brand-text rounded-xl px-4 py-3 text-sm"
        />
        <LegalSummaryAndConsent />
        {sendError && <p className="text-red-600 text-sm">{sendError}</p>}
        <button
          type="submit"
          disabled={sending}
          className="bg-brand-accent text-white rounded-full py-3 text-sm font-medium disabled:opacity-50"
        >
          {sending ? "Envoi..." : "Recevoir un code par SMS"}
        </button>
      </form>
    );
  }

  return (
    <form action={verifyAction} className="flex flex-col gap-3">
      {seller&&<input type="hidden" name="intent" value="sell"/>}
      <input type="hidden" name="phone" value={phone} />
      <p className="text-sm text-[var(--brand-muted)]">Code envoyé au {phone}</p>
      <input
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        maxLength={8}
        placeholder="Code reçu par SMS"
        className="border border-[var(--brand-border)] bg-[var(--brand-bg)] text-brand-text rounded-xl px-4 py-3 text-sm"
      />
      {verifyState.error && <p className="text-red-600 text-sm">{verifyState.error}</p>}
      <button
        type="submit"
        disabled={verifyPending}
        className="bg-brand-accent text-white rounded-full py-3 text-sm font-medium disabled:opacity-50"
      >
        {verifyPending ? "Vérification..." : "Valider le code"}
      </button>
    </form>
  );
}

function SellerPhoneRequestForm() {
  const [step, setStep] = useState<1 | 2>(1);
  const [state, formAction, pending] = useActionState(requestSellerSignup, { error: null });

  if (state.success) {
    return (
      <p className="text-sm" role="status">
        Demande enregistrée. Après validation, connecte-toi avec ton numéro : un code SMS confirmera qu’il est à toi.
      </p>
    );
  }

  return (
    <form
      action={formAction}
      onSubmit={(event) => { if (step === 1) { event.preventDefault(); setStep(2); } }}
      className="flex flex-col gap-3"
    >
      <div className={step === 1 ? "flex flex-col gap-3" : "hidden"}>
        <input name="phone" type="tel" autoComplete="tel" required pattern="\+227[0-9]{8}" placeholder="+22790000000" className="border border-[var(--brand-border)] bg-[var(--brand-bg)] text-brand-text rounded-xl px-4 py-3 text-sm" />
        <LegalSummaryAndConsent />
      </div>
      {step === 2 && (
        <>
          <input name="firstName" required maxLength={60} autoComplete="given-name" placeholder="Prénom" className="border border-[var(--brand-border)] bg-[var(--brand-bg)] text-brand-text rounded-xl px-4 py-3 text-sm" />
          <input name="lastName" required maxLength={60} autoComplete="family-name" placeholder="Nom" className="border border-[var(--brand-border)] bg-[var(--brand-bg)] text-brand-text rounded-xl px-4 py-3 text-sm" />
        </>
      )}
      {state.error && <p className="text-red-600 text-sm">{state.error}</p>}
      <button type="submit" disabled={pending} className="bg-brand-accent text-white rounded-full py-3 text-sm font-medium disabled:opacity-50">
        {step === 1 ? "Continuer" : pending ? "Envoi..." : "Envoyer ma demande"}
      </button>
    </form>
  );
}
