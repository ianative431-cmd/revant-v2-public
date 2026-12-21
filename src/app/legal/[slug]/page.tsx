import Notice from "@/components/privacy/Notice";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLegalDocument, LEGAL_DOCUMENTS } from "@/content/legal/documents";
import { LEGAL_DISCLAIMER } from "@/content/legal/types";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const doc = getLegalDocument(slug);
  if (!doc) return { title: "Document introuvable — Revant" };
  return {
    title: `${doc.title} — Revant`,
    description: doc.summary,
  };
}

export function generateStaticParams() {
  return LEGAL_DOCUMENTS.map((doc) => ({ slug: doc.slug }));
}

export default async function LegalDocumentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const doc = getLegalDocument(slug);
  if (!doc) notFound();
  if (slug === "confidentialite") return <Notice />;

  const paymentFeaturesPending = [
    "remboursement-annulation",
    "vente-achat",
    "litiges",
    "paiements",
    "payouts",
    "kyc",
    "suspension-compte",
  ].includes(doc.slug);
  const accountDeletionPending = doc.slug === "confidentialite";

  return (
    <div className="min-h-screen bg-brand-bg px-4 py-10">
      <div className="max-w-2xl mx-auto bg-white rounded-[22px] p-8">
        <Link href="/legal" className="text-sm underline text-brand-text/60">
          ← Centre juridique
        </Link>

        <h1 className="text-2xl font-bold mt-4 mb-1">{doc.title}</h1>
        <p className="text-xs text-brand-text/60 mb-6">
          Version {doc.version} — document de travail préparé le{" "}
          {new Date(doc.effectiveDate).toLocaleDateString("fr-FR")}
        </p>

        <p className="text-xs bg-brand-text/5 rounded-xl p-3 mb-6 text-brand-text/70">
          {LEGAL_DISCLAIMER}
        </p>

        {paymentFeaturesPending && (
          <p role="status" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
            Les paiements intégrés, le séquestre, les remboursements via Revant et les versements aux vendeurs ne sont pas encore activés. Les passages de ce document décrivent le fonctionnement prévu et ne signifient pas que ces services sont actuellement disponibles.
          </p>
        )}
        {accountDeletionPending && (
          <p role="status" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
            La demande de suppression depuis les paramètres n&apos;est pas encore activée. Pour exercer tes droits, utilise le contact indiqué dans ce document.
          </p>
        )}

        {doc.sections.map((section) => (
          <div key={section.heading} className="mb-5">
            <h2 className="text-base font-semibold mb-2">{section.heading}</h2>
            {section.body.map((paragraph, i) => (
              <p key={i} className="text-sm text-brand-text/80 mb-2">
                {paragraph}
              </p>
            ))}
          </div>
        ))}

        {doc.legalReviewNeeded.length > 0 && (
          <div className="mt-8 border border-amber-300 bg-amber-50 rounded-xl p-4">
            <p className="text-sm font-semibold text-amber-800 mb-2">
              Points nécessitant une validation juridique avant lancement commercial
            </p>
            <ul className="list-disc list-inside text-sm text-amber-800 space-y-1">
              {doc.legalReviewNeeded.map((point, i) => (
                <li key={i}>{point}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
