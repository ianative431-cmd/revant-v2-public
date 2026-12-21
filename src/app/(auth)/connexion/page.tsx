"use client";
import {useSearchParams} from "next/navigation";

import { useActionState, useState } from "react";
import Link from "next/link";
import { signInWithEmail, sendPhoneOtp, verifyPhoneOtp } from "../actions";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";

export default function ConnexionPage() {
  const alerts = useSearchParams().get("intent") === "alerts";
  const deleting=useSearchParams().get("intent")==="delete";
  const seller=useSearchParams().get("intent")==="sell";
  const [mode, setMode] = useState<"email" | "phone">("email");

  return (
    <div>
      <Link
        href="/"
        aria-label="Retour à l’accueil Revant"
        className="mb-4 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-[var(--brand-muted)] transition-colors hover:text-brand-accent"
      >
        <span aria-hidden="true">←</span> Retour
      </Link>
      {deleting&&<p className="mb-4 text-sm">Connecte-toi pour gérer la demande de suppression de ton compte. <Link href="/suppression-compte" className="underline">Besoin d’aide ?</Link></p>}
      <h1 className="text-xl font-bold mb-1">Connexion</h1>
      <p className="text-sm text-[var(--brand-muted)] mb-4">{alerts?"Connecte-toi pour activer et tester les alertes de ce téléphone.":seller?"Connecte-toi pour ouvrir ou retrouver ta boutique.":"Accède à ton compte Revant."}</p>
      <div data-social-login="">
      <GoogleSignInButton nextPath={alerts?"/compte/notifications":deleting?"/compte/suppression":seller?"/compte/boutique":"/compte"} />
      <p className="my-4 text-center text-xs text-[var(--brand-muted)]">ou continue avec</p>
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

      {mode === "email" ? <EmailLoginForm /> : <PhoneLoginForm />}

      <p className="text-sm text-[var(--brand-muted)] mt-6 text-center">
        Pas encore de compte ?{" "}
        <Link href={seller?"/inscription?intent=sell":"/inscription"} className="text-brand-accent font-medium underline">
          Inscris-toi
        </Link>
      </p>
    </div>
  );
}

function EmailLoginForm() {
  const alerts = useSearchParams().get("intent") === "alerts";
  const deleting=useSearchParams().get("intent")==="delete";
  const seller=useSearchParams().get("intent")==="sell";
  const [state, formAction, pending] = useActionState(signInWithEmail, { error: null });
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {alerts && <input type="hidden" name="intent" value="alerts"/>}
      {deleting&&<input type="hidden" name="intent" value="delete"/>}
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
          maxLength={128}
          placeholder="Mot de passe"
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
      <div className="flex justify-end"><Link href="/mot-de-passe-oublie" className="text-xs text-[var(--brand-muted)] underline">Mot de passe oublié ?</Link></div>
      {state.error && <p className="text-red-600 text-sm">{state.error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="bg-brand-accent text-white rounded-full py-3 text-sm font-medium disabled:opacity-50"
      >
        {pending ? "Connexion..." : "Se connecter"}
      </button>
    </form>
  );
}

function PhoneLoginForm() {
  const alerts = useSearchParams().get("intent") === "alerts";
  const deleting=useSearchParams().get("intent")==="delete";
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
        <input
          name="phone"
          type="tel"
          required
          placeholder="+22790000000"
          className="border border-[var(--brand-border)] bg-[var(--brand-bg)] text-brand-text rounded-xl px-4 py-3 text-sm"
        />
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
      {alerts && <input type="hidden" name="intent" value="alerts"/>}
      {deleting&&<input type="hidden" name="intent" value="delete"/>}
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
