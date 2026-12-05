"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { rotateSuperAdminAccessKey, type RecoveryState } from "./actions";

const initialState: RecoveryState = { error: null };

function generateAccessKey() {
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export default function SecureKeyRecoveryForm() {
  const [state, action, pending] = useActionState(rotateSuperAdminAccessKey, initialState);
  const [accessKey, setAccessKey] = useState("");
  const [confirmation, setConfirmation] = useState("");

  return (
    <main className="revant-super-admin-auth flex min-h-screen items-center justify-center px-5 py-10">
      <section className="w-full max-w-lg">
        <div className="mb-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-white/45">Revant · Accès privé</p>
          <h1 className="mt-3 text-2xl font-semibold">Réinitialiser la clé Super Admin</h1>
          <p className="mt-2 text-sm leading-6 text-white/60">
            Cette procédure remplace l’ancienne clé. Le jeton privé est à usage unique.
          </p>
        </div>

        <form action={action} className="space-y-4 rounded-3xl border p-6">
          <div>
            <label htmlFor="recovery-token" className="mb-2 block text-sm text-white/75">Jeton privé de réinitialisation</label>
            <input
              id="recovery-token"
              name="recoveryToken"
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
            <label htmlFor="recovery-username" className="mb-2 block text-sm text-white/75">Nom d’utilisateur Super Admin</label>
            <input
              id="recovery-username"
              name="username"
              autoComplete="username"
              minLength={2}
              maxLength={60}
              defaultValue="Mouraddine moussa"
              required
              className="w-full rounded-xl border px-4 py-3 outline-none"
            />
          </div>

          <div>
            <label htmlFor="new-access-key" className="mb-2 block text-sm text-white/75">Nouvelle clé personnelle (64 caractères)</label>
            <input
              id="new-access-key"
              name="accessKey"
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              minLength={64}
              maxLength={64}
              pattern="[a-fA-F0-9]{64}"
              required
              value={accessKey}
              onChange={(event) => setAccessKey(event.target.value)}
              className="w-full rounded-xl border px-4 py-3 font-mono text-sm outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-4">
              <button
                type="button"
                onClick={() => {
                  const next = generateAccessKey();
                  setAccessKey(next);
                  setConfirmation("");
                }}
                className="text-xs font-semibold underline underline-offset-4"
              >
                Générer une clé forte
              </button>
              <button
                type="button"
                disabled={!accessKey}
                onClick={() => void navigator.clipboard.writeText(accessKey)}
                className="text-xs font-semibold text-white/70 underline underline-offset-4 disabled:opacity-40"
              >
                Copier la clé
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirm-access-key" className="mb-2 block text-sm text-white/75">Confirmer la nouvelle clé</label>
            <input
              id="confirm-access-key"
              name="accessKeyConfirmation"
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              minLength={64}
              maxLength={64}
              pattern="[a-fA-F0-9]{64}"
              required
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              className="w-full rounded-xl border px-4 py-3 font-mono text-sm outline-none"
            />
          </div>

          {state.error && (
            <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">
              {state.error}
            </p>
          )}

          <button
            disabled={pending || accessKey.length !== 64 || accessKey !== confirmation}
            className="w-full rounded-xl px-5 py-3 text-sm font-semibold disabled:opacity-50"
          >
            {pending ? "Réinitialisation sécurisée…" : "Remplacer mon ancienne clé"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-white/50">
          <Link href="/super-admin-connexion" className="underline underline-offset-4">
            Retour à la connexion Super Admin
          </Link>
        </p>
      </section>
    </main>
  );
}
