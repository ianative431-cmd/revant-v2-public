"use client";

import { useActionState, useState } from "react";
import { configureInitialSuperAdminIdentity, type SecureAdminState } from "../secure-actions";

function generateKey() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}

export default function SecureConfigureForm() {
  const [state, action, pending] = useActionState(
    configureInitialSuperAdminIdentity,
    { error: null } as SecureAdminState,
  );
  const [key, setKey] = useState("");

  return (
    <main className="revant-super-admin-auth flex min-h-screen items-center justify-center px-5 py-10">
      <section className="w-full max-w-lg">
        <p className="mb-2 text-xs uppercase tracking-[.2em] text-white/45">Initialisation exceptionnelle · usage unique</p>
        <h1 className="mb-3 text-2xl font-semibold">Activer ton accès Super Admin</h1>
        <p className="mb-6 text-sm leading-6 text-white/60">
          Cette étape rattache tes identifiants au compte Super Admin existant. Le jeton privé n’est utilisé qu’une fois.
          Ensuite, la connexion quotidienne se fera uniquement avec ton nom et ta clé personnelle.
        </p>
        <form action={action} className="space-y-4 rounded-3xl border p-6">
          <div>
            <label htmlFor="bootstrap-token" className="mb-2 block text-sm text-white/75">Jeton privé d’initialisation</label>
            <input
              id="bootstrap-token"
              name="bootstrapToken"
              type="password"
              autoComplete="off"
              spellCheck={false}
              minLength={64}
              maxLength={64}
              pattern="[a-fA-F0-9]{64}"
              required
              className="w-full rounded-xl border px-4 py-3 font-mono text-sm outline-none"
            />
          </div>
          <div>
            <label htmlFor="setup-username" className="mb-2 block text-sm text-white/75">Nom d’utilisateur</label>
            <input
              id="setup-username"
              name="username"
              autoComplete="username"
              required
              minLength={2}
              maxLength={60}
              defaultValue="Mouraddine moussa"
              className="w-full rounded-xl border px-4 py-3 outline-none"
            />
          </div>
          <div>
            <label htmlFor="setup-key" className="mb-2 block text-sm text-white/75">Clé secrète personnelle (64 caractères)</label>
            <input
              id="setup-key"
              name="accessKey"
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              minLength={64}
              maxLength={64}
              pattern="[a-fA-F0-9]{64}"
              required
              value={key}
              onChange={(event) => setKey(event.target.value)}
              className="w-full rounded-xl border px-4 py-3 font-mono text-sm outline-none"
            />
            <div className="mt-2 flex gap-4">
              <button type="button" onClick={() => setKey(generateKey())} className="text-xs font-semibold underline">
                Générer une clé forte
              </button>
              <button
                type="button"
                disabled={!key}
                onClick={() => void navigator.clipboard.writeText(key)}
                className="text-xs font-semibold text-white/70 underline disabled:opacity-40"
              >
                Copier la clé
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="setup-key-confirm" className="mb-2 block text-sm text-white/75">Confirmer la clé secrète</label>
            <input
              id="setup-key-confirm"
              name="accessKeyConfirmation"
              type="password"
              autoComplete="off"
              minLength={64}
              maxLength={64}
              pattern="[a-fA-F0-9]{64}"
              required
              className="w-full rounded-xl border px-4 py-3 font-mono text-sm outline-none"
            />
          </div>
          {state.error && (
            <p role="alert" className="rounded-xl bg-red-400/10 p-3 text-sm text-red-200">{state.error}</p>
          )}
          <button disabled={pending || !key} className="w-full rounded-xl px-4 py-3 font-semibold disabled:opacity-50">
            {pending ? "Enregistrement sécurisé…" : "Activer mon accès privé"}
          </button>
        </form>
      </section>
    </main>
  );
}
