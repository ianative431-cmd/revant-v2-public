import { erasureDeadline } from "@/content/legal/contact";
import Link from "next/link";
import { getCurrentUser } from "@/server/auth/session";
import { redirect } from "next/navigation";
import { privacyRequest } from "@/server/privacy/requests";
import { card, Contact, DataEffects, PrivacyPage, secondary } from "@/components/privacy/Privacy";
import { cancelAccountDeletion, requestAccountDeletion } from "./actions";
export default async function AccountDeletionPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  if (!(await getCurrentUser())) redirect("/connexion?intent=delete");
  const { status: notice } = await searchParams;
  const request = await privacyRequest("status");
  const reviewing = request.status === "reviewing";
  return (
    <PrivacyPage
      back="/compte"
      title="Supprimer mon compte"
      description="Demande la suppression définitive de ton compte Revant et des données qui lui sont associées."
    >
      {notice === "error" && (
        <p role="alert">Action impossible. Vérifie l’état actuel de ta demande ou contacte l’équipe.</p>
      )}
      {request.status === "error" ? (
        <p role="alert" className={card}>
          Le suivi est temporairement indisponible. Tu peux contacter Revant ci-dessous.
        </p>
      ) : request.status === "staff" ? (
        <p className={card}>
          Ce compte a des responsabilités administratives. Contacte l’équipe pour organiser le transfert des
          accès et la suppression.
        </p>
      ) : (
        request.id && (
          <section className={card}>
            <h2 role="status" className="text-lg font-bold">
              {reviewing ? "Traitement en cours" : "Demande reçue"}
            </h2>
            <p>
              Référence {request.id.slice(0, 8).toUpperCase()} ·{" "}
              {new Date(request.created_at!).toLocaleDateString("fr-FR")}
            </p>
            <p>
              {reviewing
                ? "L’équipe examine ta demande. Contacte-la rapidement pour toute modification."
                : "Tu peux annuler ta demande avant sa prise en charge. Ton compte est encore actif."}
            </p>
            {reviewing && request.reviewed_at && (
              <p className="font-bold">Échéance de traitement le {erasureDeadline(request.reviewed_at)}.</p>
            )}
            {!reviewing && (
              <form action={cancelAccountDeletion}>
                <input name="requestId" value={request.id} type="hidden" />
                <button className={secondary}>Annuler ma demande</button>
              </form>
            )}
          </section>
        )
      )}
      <DataEffects />
      {request.status === "none" && (
        <section className={card}>
          <h2 className="text-lg font-bold">Confirmer la demande</h2>
          {notice === "cancelled" && <p role="status">Demande annulée. Ton compte reste actif.</p>}
          {notice === "confirmation" && <p role="alert">Recopie la phrase en majuscules.</p>}
          {notice === "limit" && <p role="alert">Limite atteinte. Réessaie dans une heure.</p>}
          <form action={requestAccountDeletion} className="space-y-4">
            <label className="grid gap-2">
              Pour confirmer, écris <strong>SUPPRIMER MON COMPTE</strong>
              <input
                autoComplete="off"
                required
                pattern="SUPPRIMER MON COMPTE"
                name="confirmation"
                className="min-h-12 w-full min-w-0 rounded-xl border border-brand-border bg-brand-bg p-3 text-base"
              />
            </label>
            <button className="min-h-12 w-full rounded-2xl bg-red-700 px-3 py-3 font-bold text-white">
              Demander la suppression
            </button>
          </form>
        </section>
      )}
      <Contact erasure />
      <Link href="/legal/confidentialite" className={secondary}>
        Politique de confidentialité
      </Link>
    </PrivacyPage>
  );
}
