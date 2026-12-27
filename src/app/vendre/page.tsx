import Link from "next/link";
import { redirect } from "next/navigation";
import { Camera, Store, UserRound } from "lucide-react";
import { getCurrentUser } from "@/server/auth/session";

export default async function SellPage() {
  if (await getCurrentUser()) redirect("/compte/boutique");
  return (
    <main className="mx-auto max-w-xl px-5 py-10">
      <Link href="/" className="inline-block py-3 text-sm">
        ← Accueil
      </Link>
      <h1 className="my-5 text-3xl font-bold tracking-tight">Vendre sur Revant</h1>
      <ol className="divide-y divide-brand-border rounded-3xl border border-brand-border bg-brand-surface px-5">
        {(
          [
            [UserRound, "Ton compte", "Utilise ton compte Revant ou inscris-toi."],
            [Store, "Ta boutique", "Choisis son nom et présente ton activité."],
            [
              Camera,
              "Ta première annonce",
              "Ajoute tes photos, le prix et l’état. Publier l’annonce ouvre ta boutique et ajoute l’article au catalogue.",
            ],
          ] as const
        ).map(([Icon, title, detail]) => (
          <li key={title} className="flex gap-4 py-5">
            <Icon className="shrink-0 text-brand-accent" aria-hidden />
            <div>
              <h2 className="font-bold">{title}</h2>
              <p className="mt-1 text-sm text-brand-muted">{detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="my-5 text-sm leading-relaxed text-brand-muted">
        Tu confirmes les demandes et les frais de livraison avec tes clients. Revant n’encaisse aucun paiement
        en ligne pour le moment.
      </p>
      <Link
        className="block rounded-full bg-brand-accent p-4 text-center font-bold text-white"
        href="/connexion?intent=sell"
      >
        Se connecter pour vendre
      </Link>
      <Link className="block p-4 text-center font-semibold underline" href="/inscription?intent=sell">
        Créer mon compte
      </Link>
    </main>
  );
}
