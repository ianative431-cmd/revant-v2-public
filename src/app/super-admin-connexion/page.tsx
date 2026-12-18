"use client";
import { useActionState } from "react";
import { loginOwner } from "./actions";
import OwnerFields from "./OwnerFields";

export default function SuperAdminConnexionPage() {
  const [state, action, pending] = useActionState(loginOwner, { error: null });
  return (
    <main className="revant-super-admin-auth flex min-h-screen items-center justify-center px-5 py-10">
      <section className="w-full max-w-md">
        <p className="text-center text-xs font-semibold uppercase tracking-[.22em]">Revant</p>
        <h1 className="mb-7 mt-3 text-center text-2xl font-semibold">Connexion Super Admin</h1>
        <form action={action} className="space-y-4 rounded-3xl border p-6">
          <OwnerFields />
          {state.error && (
            <p role="alert" className="text-sm">
              {state.error}
            </p>
          )}
          <button
            disabled={pending}
            className="w-full rounded-xl px-5 py-3 text-sm font-semibold disabled:opacity-50"
          >
            {pending ? "Vérification…" : "Se connecter"}
          </button>
        </form>
      </section>
    </main>
  );
}
