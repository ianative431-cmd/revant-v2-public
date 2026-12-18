"use client";
import { useActionState, useRef, useState } from "react";
import { requestVerification, activate } from "./actions";
import OwnerFields from "../OwnerFields";
const button = "w-full min-h-12 rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-50";
export default function Activation() {
  const [mail, send, sending] = useActionState(requestVerification, { error: null, sent: false });
  const [result, submit, saving] = useActionState(activate, { error: null });
  const proof = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");
  async function paste() {
    const field = proof.current;
    if (!field) return;
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text || text.length > 8192) throw new Error();
      field.value = text;
      setNotice("Collé. Tu peux compléter les trois champs.");
    } catch {
      field.focus();
      setNotice("Maintiens le doigt dans le champ, puis choisis « Coller ».");
    }
  }
  return (
    <div className="space-y-5 rounded-3xl border p-5">
      <div className="text-sm leading-6">
        <p>
          Dans le dernier e-mail de Supabase, maintiens le doigt sur <strong>Reset password</strong> et
          sélectionne <strong>Copier l’adresse du lien</strong>. Ne l’ouvre pas.
        </p>
        <details className="mt-2">
          <summary className="cursor-pointer py-2 underline">Je n’ai pas de lien valide</summary>
          <form action={send}>
            <p className="mb-2">Un nouvel envoi remplace le lien précédent.</p>
            <button className={button} disabled={sending || saving}>
              {sending ? "Envoi…" : "Envoyer à mon adresse vérifiée"}
            </button>
            {mail.error ? (
              <p role="alert">{mail.error}</p>
            ) : (
              mail.sent && <p role="status">Message envoyé. Utilise uniquement le dernier e-mail.</p>
            )}
          </form>
        </details>
      </div>
      <form action={submit} onReset={(event) => event.preventDefault()} className="space-y-4">
        <label className="block text-sm">
          Lien ou code reçu par e-mail
          <input
            ref={proof}
            name="proof"
            onChange={() => setNotice("")}
            type="password"
            autoComplete="one-time-code"
            required
            maxLength={8192}
            className="mt-2 block min-h-12 w-full rounded-xl border px-4 text-base"
          />
        </label>
        <button type="button" onClick={paste} disabled={saving} className={button}>
          Coller le lien ou le code
        </button>
        {notice && (
          <p role="status" className="text-sm">
            {notice}
          </p>
        )}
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
    </div>
  );
}
