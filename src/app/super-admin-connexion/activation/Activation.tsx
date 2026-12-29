"use client";
import { useActionState } from "react";
import { CircleCheck, ShieldCheck } from "lucide-react";
import { activate } from "./actions";
import OwnerFields from "../OwnerFields";

export default function Activation() {
  const [result, submit, saving] = useActionState(activate, { error: null });
  return (
    <form action={submit} className="owner-setup">
      <div className="owner-info">
        <CircleCheck size={18} />
        <p><strong>Compte Google vérifié</strong>Tu as 10 minutes à partir de la vérification pour créer ton accès.</p>
      </div>
      <fieldset disabled={saving}>
        <OwnerFields setup />
      </fieldset>
      <p>Choisis une clé de 24 à 128 caractères et conserve-la dans ton gestionnaire de mots de passe.</p>
      {result.error && (
        <p role="alert">
          {result.error}{" "}
          <a className="underline" href="/revant-maitre/activation">Reprendre</a>
        </p>
      )}
      <button type="submit" disabled={saving}>
        <ShieldCheck size={19} />
        {saving ? "Enregistrement…" : "Activer mon accès"}
      </button>
    </form>
  );
}
