"use client";
import Link from "next/link";

export default function DeliveryError({ reset }: { reset: () => void }) {
  return (
    <main role="alert" className="mx-auto max-w-xl space-y-4 px-5 py-20">
      <h1 className="text-2xl font-bold">Livraisons indisponibles</h1>
      <p>La connexion au service a échoué. Vérifie ta connexion et réessaie.</p>
      <button
        type="button"
        onClick={reset}
        className="min-h-11 rounded-full bg-brand-accent px-5 font-bold text-white"
      >
        Réessayer
      </button>
      <Link className="ml-4 underline" href="/compte">
        Mon compte
      </Link>
    </main>
  );
}
