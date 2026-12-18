import Link from "next/link";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import SupportTicketForm from "./SupportTicketForm";

export default async function NouveauDossierSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ demande?: string }>;
}) {
  const activation = (await searchParams).demande === "livreur";
  await requireUserWithLegalConsent();
  return (
    <main className="min-h-screen bg-brand-bg px-4 pb-8 pt-32">
      <div className="mx-auto w-full max-w-2xl">
        <Link href="/compte/support" className="text-sm text-brand-text/60 underline">
          ← Assistance Revant
        </Link>
        <h1 className="mt-5 text-2xl font-black text-brand-text">
          {activation ? "Devenir livreur" : "Contacter l’assistance"}
        </h1>
        <p className="mt-2 mb-6 text-sm text-brand-text/60">
          {activation
            ? "Indique ta ville, ton moyen de transport et tes disponibilités. L’équipe Revant examinera ta demande. Suis sa réponse dans Assistance."
            : "Décris ton problème. Tu pourras suivre les réponses dans ton espace d’assistance."}
        </p>
        <SupportTicketForm activation={activation} />
      </div>
    </main>
  );
}
