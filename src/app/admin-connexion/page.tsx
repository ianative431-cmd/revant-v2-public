"use client";

import Link from "next/link";
import Image from "next/image";
import { useActionState } from "react";
import { signInSuperAdmin, type AdminLoginState } from "./actions";

const initial: AdminLoginState = { error: null };

export default function AdminConnexionPage() {
  const [state, action, pending] = useActionState(signInSuperAdmin, initial);

  return (
    <main className="revant-super-admin-auth flex min-h-screen items-center justify-center px-5 py-10">
      <section className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-[#2A394B] bg-[#131B27]">
            <Image
              src="/images/logo-revant-officiel-512.png?v=20261104"
              alt="Revant Super Admin"
              width={80}
              height={80}
              priority
              unoptimized
              className="h-full w-full object-contain p-1"
            />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-white/45">Revant · Accès privé</p>
          <h1 className="mt-3 text-2xl font-semibold">Super Admin</h1>
          <p className="mt-2 text-sm text-white/55">Connexion personnelle, sans Google.</p>
        </div>

        <form action={action} className="space-y-4 rounded-3xl border p-6">
          <div>
            <label htmlFor="admin-username" className="mb-2 block text-sm text-white/75">Nom d’utilisateur</label>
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
            <label htmlFor="admin-access-key" className="mb-2 block text-sm text-white/75">Clé secrète personnelle</label>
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
            {pending ? "Vérification sécurisée…" : "Accéder au Super Admin"}
          </button>
          <p className="text-center text-xs text-white/40">Identité et rôle Super Admin vérifiés côté serveur.</p>
        </form>

        <p className="mt-5 text-center text-sm text-white/50">
          <Link href="/admin-connexion/initialiser" className="underline underline-offset-4">
            Première configuration du Super Admin
          </Link>
        </p>
        <p className="mt-3 text-center text-sm text-white/50">
          <Link href="/admin-connexion/reinitialiser-cle" className="underline underline-offset-4">
            Réinitialiser ma clé avec un jeton privé
          </Link>
        </p>
        <p className="mt-4 text-center text-sm text-white/45">
          <Link href="/" className="underline underline-offset-4">Retour à Revant</Link>
        </p>
      </section>
    </main>
  );
}
