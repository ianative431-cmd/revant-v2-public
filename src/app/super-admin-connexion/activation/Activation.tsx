"use client";
import { useActionState } from "react";
import { activate } from "./actions";
import OwnerFields from "../OwnerFields";
export default function Activation() {
  const [result, submit, saving] = useActionState(activate, { error: null });
  return (
    <form action={submit} className="space-y-4 rounded-3xl border p-5">
      <p className="text-sm">Compte Google vérifié. Tu as 10 minutes pour enregistrer ton accès.</p>
      <OwnerFields setup />
      <p className="text-sm">
        Choisis une clé unique de 24 à 128 caractères. Garde-la dans ton gestionnaire de mots de passe.
      </p>
      {result.error && (
        <p role="alert">
          {result.error}{" "}
          <a className="underline" href="/revant-maitre/activation">
            Reprendre
          </a>
        </p>
      )}
      <button className="min-h-12 w-full rounded-xl px-4 py-3 font-semibold" disabled={saving}>
        {saving ? "Enregistrement…" : "Enregistrer mon accès"}
      </button>
    </form>
  );
}
