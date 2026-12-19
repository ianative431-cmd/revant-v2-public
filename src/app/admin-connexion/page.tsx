"use client";

import Wave from "../admin/WorkspaceWave";
import { useActionState, useState } from "react";
import { signInTeamAdmin, type AdminLoginState } from "./actions";

const initial: AdminLoginState = { error: null };

export default function AdminConnexionPage() {
  const [marketing, setMarketing] = useState(false);
  const [state, action, pending] = useActionState(signInTeamAdmin, initial);

  return (
    <main className="revant-super-admin-auth manual-login flex min-h-screen items-center justify-center px-5 py-10">
      <section className="w-full max-w-md">
        <div className="manual-title">
          <Wave/>
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-white/45">
            Revant · Équipe
          </p>
          <h1 className="mt-3 text-2xl font-semibold">{marketing ? "Admin Marketing" : "Administrateur"}</h1>
          <p className="mt-2 text-sm text-white/55">Utilise les identifiants remis par ton responsable.</p>
        </div>

        <form key={String(marketing)} action={action} className="space-y-4 rounded-3xl border p-6">
          <input type="hidden" name="accessScope" value="admin" />
          {!marketing ? (
            <>
              <label className="grid gap-2 text-sm">
                Nom
                <input
                  className="w-full rounded-xl border px-4 py-3"
                  required
                  name="lastName"
                  minLength={2}
                  maxLength={55}
                  autoComplete="family-name"
                />
              </label>
              <label className="grid gap-2 text-sm">
                Prénom
                <input
                  className="w-full rounded-xl border px-4 py-3"
                  required
                  name="firstName"
                  minLength={2}
                  maxLength={55}
                  autoComplete="given-name"
                />
              </label>
            </>
          ) : (
            <div>
              <label htmlFor="admin-username" className="mb-2 block text-sm text-white/75">
                Nom d’accès
              </label>
              <input
                id="admin-username"
                name="username"
                autoComplete="username"
                maxLength={60}
                required
                className="w-full rounded-xl border px-4 py-3 outline-none"
              />
            </div>
          )}
          <div>
            <label htmlFor="admin-access-key" className="mb-2 block text-sm text-white/75">
              Clé d’accès personnelle
            </label>
            <input
              id="admin-access-key"
              name="accessKey"
              type="password"
              autoComplete="current-password"
              minLength={marketing ? 64 : 24}
              maxLength={marketing ? 64 : 128}
              pattern={marketing ? "[a-fA-F0-9]{64}" : undefined}
              required
              className="w-full rounded-xl border px-4 py-3 font-mono text-sm outline-none"
            />
          </div>
          {state.error && (
            <p
              role="alert"
              className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200"
            >
              {state.error}
            </p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-xl px-5 py-3 text-sm font-semibold disabled:opacity-50"
          >
            {pending ? "Vérification sécurisée…" : "Se connecter"}
          </button>
          <p className="text-center text-xs text-white/40">
            Identité, clé et autorisations vérifiées côté serveur.
          </p>
        </form>

        <button
          type="button"
          disabled={pending}
          className="mt-5 w-full rounded-xl py-3 text-sm"
          onClick={() => setMarketing((v) => !v)}
        >
          {marketing ? "Retour à l’accès Administrateur" : "Accès Admin Marketing"}
        </button>
      </section>
    </main>
  );
}
