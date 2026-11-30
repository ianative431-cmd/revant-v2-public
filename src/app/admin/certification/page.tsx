import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/server/auth/roles";
import { hasAal2, isTrustedSuperAdminDevice } from "@/server/auth/super-admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCertificationManagementData } from "@/server/admin/certifications";
import CertificationShopActions from "./CertificationShopActions";

type Filter = "all" | "to_certify" | "certified" | "revoked" | "pro" | "classic";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Toutes les boutiques" },
  { key: "to_certify", label: "Demandes en attente" },
  { key: "certified", label: "Certifiées" },
  { key: "revoked", label: "Révoquées" },
  { key: "pro", label: "Professionnelles" },
  { key: "classic", label: "Classiques" },
];

const ERROR_LABEL: Record<string, string> = {
  invalid: "La demande est invalide.",
  note: "Le motif doit contenir entre 5 et 500 caractères.",
  kyc: "Le dossier KYC du vendeur doit être approuvé avant cette décision.",
  inactive: "Seule une boutique active peut recevoir la certification bleue.",
  missing: "Aucune certification active n’a été trouvée pour cette boutique.",
  request: "Cette boutique n'a pas déposé de demande de certification.",
  save: "La décision n’a pas pu être enregistrée. Vérifie la session de confiance et réessaie.",
};

export default async function AdminCertificationPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; error?: string; notice?: string; shopId?: string }>;
}) {
  const user = await requireSuperAdmin();
  const authClient = await createSupabaseServerClient();
  if (!(await hasAal2(authClient)) || !(await isTrustedSuperAdminDevice(user.id))) redirect("/admin-connexion?reason=device");

  const [{ filter: requestedFilter, error, notice, shopId }, shops] = await Promise.all([
    searchParams,
    getCertificationManagementData(),
  ]);
  const filter: Filter = FILTERS.some((item) => item.key === requestedFilter)
    ? (requestedFilter as Filter)
    : "all";

  const counts: Record<Filter, number> = {
    all: shops.length,
    to_certify: shops.filter((shop) => shop.certificationStatus === "pending").length,
    certified: shops.filter((shop) => shop.certificationStatus === "approved").length,
    revoked: shops.filter((shop) => shop.certificationStatus === "revoked").length,
    pro: shops.filter((shop) => shop.isPro).length,
    classic: shops.filter((shop) => !shop.isPro).length,
  };

  const visible = shops.filter((shop) => {
    if (filter === "to_certify") return shop.certificationStatus === "pending";
    if (filter === "certified") return shop.certificationStatus === "approved";
    if (filter === "revoked") return shop.certificationStatus === "revoked";
    if (filter === "pro") return shop.isPro;
    if (filter === "classic") return !shop.isPro;
    return true;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#2563EB]">Revant · Contrôle des boutiques</p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-[#202939]">Certification des boutiques</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#667085]">
            Les demandes explicites des vendeurs arrivent ici. Le système peut attribuer automatiquement le badge bleu si les critères vérifiables sont réunis ; sinon, tu peux examiner les demandes en attente, les approuver ou les refuser manuellement.
          </p>
        </div>
        <Link href="/admin/boutiques" className="text-xs font-semibold text-[#475467] underline">Voir toutes les boutiques</Link>
      </header>

      {error && ERROR_LABEL[error] && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{ERROR_LABEL[error]}</p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          {notice === "certified" ? "Demande approuvée : le badge bleu est maintenant actif." :
            notice === "rejected" ? "Demande refusée. Le vendeur pourra présenter une nouvelle demande." :
            "Certification révoquée : le badge bleu n’est plus affiché."}
          {shopId ? " Décision enregistrée." : ""}
        </p>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {FILTERS.map((item) => (
          <Link
            key={item.key}
            href={"/admin/certification?filter=" + item.key}
            aria-current={filter === item.key ? "page" : undefined}
            className={"rounded-2xl border p-3 transition " + (filter === item.key ? "border-[#2563EB] bg-[#EFF6FF]" : "border-[#E8E3DC] bg-white hover:border-[#C8BFB3]")}
          >
            <p className="text-[10px] font-semibold leading-4 text-[#667085]">{item.label}</p>
            <p className="mt-2 text-xl font-black tabular-nums text-[#202939]">{counts[item.key]}</p>
          </Link>
        ))}
      </section>

      <section className="space-y-3">
        {visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D9D2C8] bg-white px-6 py-12 text-center">
            <h2 className="text-base font-bold text-[#202939]">Aucune boutique dans cette catégorie</h2>
            <p className="mt-2 text-sm text-[#667085]">Les demandes réelles apparaîtront ici après leur dépôt par les vendeurs.</p>
          </div>
        ) : visible.map((shop) => {
          const certified = shop.certificationStatus === "approved";
          const kycApproved = shop.kycStatus === "approved";
          const type = shop.isRestaurant ? "Restaurant" : shop.isPremium ? "Boutique Premium" : shop.isPro ? "Boutique professionnelle" : "Boutique classique";
          const statusLabel: Record<string, string> = { draft: "Brouillon", pending: "En attente", active: "Active", suspended: "Suspendue", closed: "Fermée" };
          const certificationLabel = shop.certificationStatus === "pending" ? "Demande en attente" : shop.certificationStatus === "approved" ? "Badge bleu actif" : shop.certificationStatus === "revoked" ? "Certification révoquée" : shop.certificationStatus === "rejected" ? "Demande refusée" : "Aucune demande";
          return (
            <article key={shop.id} className="rounded-2xl border border-[#E8E3DC] bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-[#202939]">{shop.name}</h2>
                    {certified && <span className="rounded-full bg-blue-600 px-2.5 py-1 text-[10px] font-bold text-white">✓ Boutique certifiée</span>}
                    {shop.isPro && <span className="rounded-full bg-[#202939] px-2.5 py-1 text-[10px] font-bold text-white">Professionnelle</span>}
                    {shop.isPremium && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-900">Premium</span>}
                  </div>
                  <p className="mt-1 break-all text-xs text-[#667085]">/{shop.slug} · {shop.ownerName ?? "Vendeur"} · {shop.city ?? "Ville non renseignée"} · {shop.countryCode}</p>
                </div>
                <div className="text-right text-[11px] text-[#667085]">
                  <p>{type}</p>
                  <p className="mt-1">État boutique : {statusLabel[shop.status] ?? shop.status}</p>
                  <p className="mt-1">KYC vendeur : {kycApproved ? "Approuvé" : shop.kycStatus === "pending" ? "En attente" : shop.kycStatus === "rejected" ? "Refusé" : "Non commencé"}</p>
                  <p className="mt-1 font-semibold">{certificationLabel}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px] text-[#667085]">
                <Link href={"/shop/" + shop.slug} className="font-semibold text-[#2563EB] underline">Ouvrir la vitrine</Link>
                <span>Créée le {new Date(shop.createdAt).toLocaleDateString("fr-FR")}</span>
                {shop.certificationReviewedAt && <span>Décision certification : {new Date(shop.certificationReviewedAt).toLocaleDateString("fr-FR")}</span>}
              </div>
              <CertificationShopActions shopId={shop.id} certificationStatus={shop.certificationStatus} />
            </article>
          );
        })}
      </section>
    </div>
  );
}
