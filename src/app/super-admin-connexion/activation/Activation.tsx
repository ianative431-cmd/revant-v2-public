"use client";
import { useActionState } from "react";
import { requestVerification, activate } from "./actions";
import OwnerFields from "../OwnerFields";
const button = "w-full min-h-12 rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-50";
export default function Activation() {
  const [mail, send, sending] = useActionState(requestVerification, { error: null, sent: false });
  const [result, submit, saving] = useActionState(activate, { error: null });
  return (
    <div className="space-y-5 rounded-3xl border p-5">
      <form action={send}>
        <button className={button} disabled={sending || saving}>
          {sending ? "Envoi…" : mail.sent ? "Renvoyer le message" : "Envoyer à mon adresse vérifiée"}
        </button>
        {mail.error && <p role="alert">{mail.error}</p>}
      </form>
      {mail.sent && (
        <form action={submit} className="space-y-4">
          <p role="status" className="text-sm">
            Ouvre le message de Revant. Copie le lien de réinitialisation sans l’ouvrir, ou le code reçu.
            Colle-le uniquement ici.
          </p>
          <label className="block text-sm">
            Lien ou code reçu par e-mail
            <input
              name="proof"
              type="password"
              autoComplete="one-time-code"
              required
              maxLength={2048}
              className="mt-2 block min-h-12 w-full rounded-xl border px-4 text-base"
            />
          </label>
          <OwnerFields setup />
          <p className="text-sm">
            Choisis une clé unique de 24 à 128 caractères et enregistre-la dans ton gestionnaire de mots de
            passe. Cette page sera fermée après activation.
          </p>
          {result.error && <p role="alert">{result.error}</p>}
          <button className={button} disabled={saving || sending}>
            {saving ? "Enregistrement…" : "Enregistrer mon accès"}
          </button>
        </form>
      )}
    </div>
  );
}
