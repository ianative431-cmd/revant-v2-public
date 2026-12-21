import Link from "next/link";
import { ArrowLeft, ArrowUpRight, ShieldCheck, Mail } from "lucide-react";
import { CONTACT_EMAIL, PRIVACY_TIMING } from "@/content/legal/contact";
import type { ReactNode } from "react";

export const card = "min-w-0 space-y-3 rounded-3xl border border-brand-border bg-brand-surface p-5 sm:p-6";
export const primary =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-accent px-4 py-3 text-center text-sm font-bold text-[var(--brand-accent-contrast)]";
export const secondary =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-brand-border px-4 py-3 text-center text-sm font-semibold";
export function PrivacyPage({
  title,
  description,
  back = "/",
  children,
}: {
  title: string;
  description: string;
  back?: string;
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-brand-bg px-4 pb-32 pt-4 text-brand-text">
      <div className="mx-auto grid max-w-2xl gap-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
        <Link href={back} className="inline-flex min-h-11 w-fit items-center gap-2 font-semibold">
          <ArrowLeft size={17} />
          {back === "/" ? "Revant" : "Mon compte"}
        </Link>
        <header className="space-y-3 py-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-brand-muted">
            <ShieldCheck size={18} />
            Revant · Aide et confidentialité
          </div>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight">{title}</h1>
          <p className="text-base text-brand-muted">{description}</p>
        </header>
        {children}
      </div>
    </main>
  );
}
export function DataEffects() {
  return (
    <section className={card}>
      <h2 className="text-lg font-bold">Que deviennent mes données ?</h2>
      <p>
        La suppression est définitive. Elle concerne le compte Revant, son profil, ses coordonnées, les
        adresses, photos, annonces, messages, favoris et identifiants de notification. Les contenus qui
        doivent rester consultables pour une commande ou un litige sont supprimés ou anonymisés dès que
        possible.
      </p>
      <p>
        Une vente en cours, un remboursement ou un solde à régler peuvent nécessiter une vérification. Seules
        les données nécessaires aux obligations comptables et légales, au règlement des litiges ou à la
        prévention de la fraude sont conservées pendant la durée requise pour chaque obligation.
      </p>
      <p>{PRIVACY_TIMING}</p>
    </section>
  );
}
export function Contact({ erasure = false }: { erasure?: boolean }) {
  const subject = encodeURIComponent(
    erasure ? "Demande de suppression de mon compte Revant" : "Assistance Revant",
  );
  return (
    <section className={card}>
      <h2 className="text-lg font-bold">
        {erasure ? "Plus accès à ton compte ?" : "Contacter l’équipe Revant"}
      </h2>
      <p>
        {erasure
          ? "Écris depuis l’adresse associée au compte si possible. Indique que tu souhaites supprimer ton compte et ses données. L’équipe vérifiera ton identité."
          : "Décris le problème et précise la référence de commande si nécessaire."}{" "}
        Ne communique jamais ton mot de passe, un code de connexion ou tes coordonnées bancaires.
      </p>
      <a className={secondary} href={"mailto:" + CONTACT_EMAIL + "?subject=" + subject}>
        <Mail size={17} />
        {CONTACT_EMAIL}
      </a>
    </section>
  );
}
export function PrivacyLinks() {
  return (
    <nav className={card} aria-label="Aide et confidentialité">
      {[
        ["Confidentialité", "/legal/confidentialite"],
        ["Supprimer mon compte", "/suppression-compte"],
        ["Assistance", "/assistance"],
      ].map(([l, url]) => (
        <Link className="flex min-h-11 items-center justify-between font-semibold" key={url} href={url}>
          {l}
          <ArrowUpRight size={17} />
        </Link>
      ))}
    </nav>
  );
}
