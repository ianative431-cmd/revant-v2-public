"use client";
import { useActionState, useState } from "react";
import { KeyRound, UserPlus, ArrowUpRight } from "lucide-react";
import { manageManualAdmin } from "@/server/admin/manual-actions";

type Account = { user_id: string; username: string; active: boolean };
export default function ManualAdmin({ accounts }: { accounts: Account[] }) {
  const [message, action, pending] = useActionState(manageManualAdmin, "");
  const [target, setTarget] = useState("");
  const selected = accounts.find((a) => a.user_id === target);
  return (
    <section id="administrateurs" className="studio-panel manual-access">
      <div className="studio-row">
        <h2 className="flex items-center gap-2">
          <UserPlus size={21} />
          Administrateurs
        </h2>
        <a href="https://revant-admin-private.onrender.com/admin-connexion" className="studio-gear">
          Page de connexion <ArrowUpRight size={16} />
        </a>
      </div>
      <p className="text-sm">
        Accès aux opérations et à la gestion d’équipe. Les retraits et les réglages du Super Admin restent
        protégés.
      </p>
      <select
        className="w-full"
        aria-label="Compte administrateur"
        disabled={pending}
        value={target}
        onChange={(e) => setTarget(e.target.value)}
      >
        <option value="">Créer un administrateur</option>
        {accounts.map((a) => (
          <option key={a.user_id} value={a.user_id}>
            {a.username} · {a.active ? "Actif" : "Révoqué"}
          </option>
        ))}
      </select>
      <form key={target} action={action} className="grid gap-4">
        <input type="hidden" name="target" value={target} />
        {!selected && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              Nom
              <input name="lastName" minLength={2} maxLength={55} autoComplete="off" required />
            </label>
            <label>
              Prénom
              <input name="firstName" minLength={2} maxLength={55} autoComplete="off" required />
            </label>
          </div>
        )}
        <label>
          {selected ? "Nouvelle clé personnalisée" : "Clé d’accès personnalisée"}
          <input
            name="accessKey"
            type="password"
            minLength={24}
            maxLength={128}
            autoComplete="new-password"
            required
          />
        </label>
        <small>
          24 à 128 caractères. Utilise une clé unique. Elle ne sera plus affichée après enregistrement.
        </small>
        <button
          className="studio-action gap-2"
          disabled={pending}
          name="operation"
          value={selected ? "rotate" : "create"}
        >
          <KeyRound size={17} />
          {pending
            ? "Enregistrement…"
            : selected
              ? selected.active
                ? "Remplacer la clé et fermer les sessions"
                : "Réactiver avec cette clé"
              : "Enregistrer l’administrateur"}
        </button>
      </form>
      {selected?.active && (
        <form
          action={action}
          onSubmit={(e) => {
            if (!window.confirm("Révoquer cet accès et fermer toutes ses sessions administratives ?"))
              e.preventDefault();
          }}
        >
          <input type="hidden" name="target" value={target} />
          <button name="operation" value="revoke" disabled={pending}>
            Révoquer l’accès
          </button>
        </form>
      )}
      <strong role="status" className="text-sm">
        {message}
      </strong>
    </section>
  );
}
