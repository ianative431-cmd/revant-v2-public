"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInSuperAdmin, type AdminLoginState } from "../admin-connexion/actions";

const initial: AdminLoginState = { error: null };

export default function SuperAdminConnexionPage() {
  const [state, action, pending] = useActionState(signInSuperAdmin, initial);

  return (
    <main className="revant-super-admin-auth flex min-h-screen items-center justify-center px-5 py-10">
      <section className="w-full max-w-md">
        <div className="mb-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-white/45">Revant · Accès supérieur privé</p>
          <h1 className="mt-3 text-2xl font-semibold">Connexion Super Admin</h1>
          <p className="mt-2 text-sm text-white/55">Espace réservé au compte Super Admin principal.</p>
        </div>

        <form action={action} className="space-y-4 rounded-3xl border p-6">
          <input type="hidden" name="accessScope" value="super_admin" />
          <div>
            <label htmlFor="admin-username" className="mb-2 block text-sm text-white/75">Nom d’accès</label>
            <input
              id="admin-username"
              name="username"
              autoComplete="username"
              maxLength={60}
              required
              className="w-full rounded-xl border px-4 py-3 outline-none"
            />
          </div>
          <div>
            <label htmlFor="admin-access-key" className="mb-2 block text-sm text-white/75">Clé d’accès personnelle</label>
            <input
              id="admin-access-key"
              name="accessKey"
              type="password"
              autoComplete="current-password"
              minLength={64}
              maxLength={64}
              pattern="[a-fA-F0-9]{64}"
              required
              className="w-full rounded-xl border px-4 py-3 font-mono text-sm outline-none"
            />
          </div>
          {state.error && (
            <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">
              {state.error}
            </p>
          )}
          <button
            disabled={pending}
            className="w-full rounded-xl px-5 py-3 text-sm font-semibold disabled:opacity-50"
          >
            {pending ? "Vérification sécurisée…" : "Se connecter"}
          </button>
          <p className="text-center text-xs text-white/40">Identité, clé et autorisations vérifiées côté serveur.</p>
        </form>

        <p className="mt-5 text-center text-sm text-white/50">
          <Link href="/super-admin-connexion/initialiser" className="underline underline-offset-4">
            Première configuration du Super Admin
          </Link>
        </p>
        <p className="mt-3 text-center text-sm text-white/50">
          <Link href="/super-admin-connexion/reinitialiser-cle" className="underline underline-offset-4">
            Réinitialiser ma clé avec un jeton privé
          </Link>
        </p>
        <p className="mt-4 text-center text-sm text-white/45">
          Accès équipe Admin ? <Link href="/admin-connexion" className="underline underline-offset-4">Ouvrir la connexion Admin</Link>
        </p>
        <p className="mt-3 text-center text-sm text-white/45">
          <Link href="/" className="underline underline-offset-4">Retour à Revant</Link>
        </p>
      </section>
    </main>
  );
}
