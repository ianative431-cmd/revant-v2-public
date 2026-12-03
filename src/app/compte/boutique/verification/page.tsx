import Link from "next/link";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getShopByOwnerId } from "@/server/shops/shops";
import { submitKycDocument } from "@/server/kyc/actions";
import { submitShopCertificationRequest } from "@/server/shops/certification-actions";

const STATUS_LABELS: Record<string, string> = {
  not_started: "Non commencé",
  pending: "En attente de vérification",
  approved: "Vérification d'identité approuvée",
  rejected: "Dossier refusé",
  expired: "Document expiré",
};

const ERRORS: Record<string, string> = {
  identity: "Vérifie le nom légal (2 à 120 caractères).",
  type: "Choisis un type de document valide.",
  country: "Indique le code pays à deux lettres (ex. NE).",
  last4: "Les quatre derniers chiffres doivent être numériques.",
  size: "Le fichier est obligatoire et ne doit pas dépasser 8 Mo.",
  format: "Format accepté : PDF, JPG ou PNG.",
  load: "Impossible de charger ton dossier. Réessaie plus tard.",
  locked: "Ton dossier est déjà en cours de vérification ou approuvé.",
  upload: "Le document n'a pas pu être envoyé. Réessaie.",
  save: "Le document a été envoyé, mais l'enregistrement du dossier a échoué. Contacte le support.",
  kyc: "Ton identité doit d'abord être vérifiée par Revant.",
  inactive: "Ta boutique doit être publiée et active avant de demander la certification.",
  pending: "Ta demande de certification est déjà en attente.",
  certified: "Cette boutique possède déjà le badge bleu.",
  request: "La demande de certification n'a pas pu être enregistrée. Réessaie.",
  "no-shop": "Aucune boutique n'est associée à ce compte.",
};

export default async function VerificationBoutiquePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; submitted?: string; request?: string }>;
}) {
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const shop = await getShopByOwnerId(supabase, user.id);
  const params = await searchParams;

  if (!shop) {
    return (
      <main className="min-h-screen bg-brand-bg px-4 py-10">
        <div className="mx-auto max-w-xl rounded-[24px] border border-[var(--brand-border)] bg-[var(--brand-surface)] p-6 shadow-sm">
          <h1 className="text-xl font-bold">Certification de la boutique</h1>
          <p className="mt-3 text-sm text-brand-text/70">Crée d'abord ta boutique pour déposer ta demande.</p>
          <Link href="/boutiques/creer" className="mt-5 inline-block rounded-full bg-brand-accent px-5 py-3 text-sm text-white">Créer ma boutique</Link>
        </div>
      </main>
    );
  }

  const admin = createSupabaseAdminClient();
  const [{ data: kyc }, { data: certification }] = await Promise.all([
    admin.from("kyc_profiles").select("status,legal_name,document_type,submitted_at,rejection_reason,document_path").eq("user_id", user.id).maybeSingle(),
    supabase.from("certifications").select("id,status,reviewed_at").eq("shop_id", shop.id).eq("type", "shop").maybeSingle(),
  ]);
  const kycStatus = kyc?.status ?? "not_started";
  const certificationStatus = certification?.status ?? null;
  const isCertified = certificationStatus === "approved";
  const canSubmitKyc = kycStatus === "not_started" || kycStatus === "rejected" || kycStatus === "expired" || (kycStatus === "pending" && !kyc?.document_path);
  const canRequestCertification = kycStatus === "approved" && certificationStatus !== "pending" && certificationStatus !== "approved";

  return (
    <main className="min-h-screen bg-brand-bg px-4 py-10">
      <div className="mx-auto max-w-2xl rounded-[26px] border border-[var(--brand-border)] bg-[var(--brand-surface)] p-5 shadow-sm sm:p-8">
        <Link href="/compte/boutique" className="text-sm text-brand-text/60 underline">← Ma boutique</Link>
        <h1 className="mt-4 text-2xl font-black tracking-tight text-[var(--brand-text)]">Certification de ma boutique</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--brand-muted)]">
          La certification bleue Revant est gratuite. Commence par transmettre ton justificatif d'identité. Une fois ton identité approuvée, tu pourras demander la certification de cette boutique. Chaque boutique est examinée individuellement : la vérification du vendeur ne certifie pas automatiquement toutes ses boutiques.
        </p>

        <section className="mt-6 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-bg)] p-4">
          <p className="text-xs text-[var(--brand-muted)]">Vérification d'identité</p>
          <p className="mt-1 font-bold text-[var(--brand-text)]">{STATUS_LABELS[kycStatus] ?? "Statut inconnu"}</p>
          {kyc?.legal_name && <p className="mt-1 text-xs text-[var(--brand-muted)]">{kyc.legal_name} · {kyc.document_type ?? "Document"}</p>}
          {kyc?.submitted_at && <p className="mt-1 text-xs text-[var(--brand-muted)]">Déposé le {new Date(kyc.submitted_at).toLocaleDateString("fr-FR")}</p>}
          {kyc?.rejection_reason && <p className="mt-3 text-sm text-red-700">Motif : {kyc.rejection_reason}</p>}
        </section>

        {isCertified && <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-xs font-bold text-white"><span aria-hidden="true">✓</span> Boutique certifiée</div>}
        {params.submitted === "1" && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">Ton justificatif d'identité a été transmis. La certification sera une étape distincte après validation de ton identité.</p>}
        {params.request === "automatic" && <p className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">Félicitations : les contrôles automatiques sont satisfaits. Le badge bleu est activé sur ta boutique.</p>}
        {params.request === "pending" && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Ta demande est bien enregistrée. Elle est en attente d'examen manuel par l'équipe Revant.</p>}
        {params.error && ERRORS[params.error] && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{ERRORS[params.error]}</p>}

        {canSubmitKyc && (
          <form action={submitKycDocument} className="mt-6 space-y-4">
            <h2 className="text-base font-bold text-[var(--brand-text)]">1. Vérifier mon identité</h2>
            <label className="block text-sm font-semibold text-[var(--brand-muted)]">Nom complet légal
              <input name="legalName" required minLength={2} maxLength={120} autoComplete="name" className="mt-1 w-full rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm text-[var(--brand-text)] focus:border-[var(--brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/15" />
            </label>
            <label className="block text-sm font-medium">Type de justificatif
              <select name="documentType" required defaultValue="" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-3">
                <option value="" disabled>Choisir un document</option>
                <option value="national_id">Carte nationale d'identité</option>
                <option value="passport">Passeport</option>
                <option value="driver_license">Permis de conduire</option>
              </select>
            </label>
            <label className="block text-sm font-medium">Pays émetteur (code à 2 lettres)
              <input name="country" required minLength={2} maxLength={2} defaultValue="NE" placeholder="NE" className="mt-1 w-full rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm uppercase text-[var(--brand-text)] focus:border-[var(--brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/15" />
            </label>
            <label className="block text-sm font-medium">4 derniers chiffres (facultatif)
              <input name="last4" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="1234" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-3" />
            </label>
            <label className="block text-sm font-medium">Photo ou scan du document
              <input name="document" type="file" required accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="mt-1 block w-full rounded-xl border border-dashed border-[var(--brand-border)] bg-[var(--brand-bg)] p-4 text-sm text-[var(--brand-text)] file:mr-3 file:rounded-full file:border-0 file:bg-[var(--brand-accent)] file:px-4 file:py-2 file:text-xs file:font-bold file:text-white" />
              <span className="mt-1 block text-xs leading-5 text-[var(--brand-muted)]">PDF, JPG ou PNG · 8 Mo maximum. N'envoie jamais ton mot de passe ni tes coordonnées bancaires.</span>
            </label>
            <button type="submit" className="w-full rounded-full bg-[var(--brand-accent)] px-5 py-3 text-sm font-bold text-[var(--brand-accent-contrast)] transition hover:brightness-95">Envoyer mon identité pour vérification</button>
          </form>
        )}

        {kycStatus === "pending" && <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Ton identité est en cours de vérification. Tu pourras envoyer ta demande de badge bleu dès que ce contrôle sera approuvé.</p>}

        {kycStatus === "approved" && !isCertified && certificationStatus !== "pending" && (
          <section className="mt-6 rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
            <h2 className="text-base font-bold text-[#1D4ED8]">2. Demander le badge bleu</h2>
            <p className="mt-2 text-sm leading-6 text-[#334155]">
              Revant vérifiera automatiquement les informations déjà présentes : boutique active, téléphone confirmé, profil de boutique complet et au moins un produit publié. Si tous les contrôles passent, la certification sera accordée immédiatement. Sinon, la demande sera placée dans la file d'attente du Super Admin pour examen manuel.
            </p>
            <form action={submitShopCertificationRequest} className="mt-4">
              <button type="submit" className="w-full rounded-full bg-blue-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-700">Demander gratuitement la certification bleue</button>
            </form>
          </section>
        )}

        {certificationStatus === "pending" && <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Ta demande de certification est en attente. Tu peux suivre son évolution ici.</p>}
        {isCertified && <p className="mt-4 text-sm leading-6 text-[var(--brand-muted)]">Ta boutique a obtenu le badge bleu Revant. Cette certification est gratuite et indépendante des offres professionnelles Premium.</p>}
      </div>
    </main>
  );
}
