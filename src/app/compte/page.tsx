import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { signOutAction } from "../(auth)/actions";
import Link from "next/link";
import AvatarUploader from "@/components/profile/AvatarUploader";
import SignOutForm from "@/components/native/SignOutForm";

export default async function ComptePage() {
  const user = await requireUserWithLegalConsent();
  return (
    <div className="min-h-screen bg-brand-bg px-4 py-8 flex justify-center sm:py-10">
      <div className="w-full max-w-xl space-y-5 rounded-[26px] border border-[var(--brand-border)] bg-[var(--brand-surface)] p-5 shadow-sm sm:p-8">
        <AvatarUploader
          userId={user.id}
          initialAvatarUrl={(user.user_metadata?.avatar_url as string | undefined) ?? null}
          email={user.email}
          phone={user.phone}
        />
        <h1 className="mb-1 text-center text-2xl font-black tracking-tight text-[var(--brand-text)]">Mon compte</h1>
        <p className="mb-2 text-center text-sm text-[var(--brand-muted)]">Connecté avec succès.</p>
        <dl className="space-y-3 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-bg)] p-4 text-sm">
          {user.email && <div className="flex justify-between"><dt className="text-[var(--brand-muted)]">E-mail</dt><dd>{user.email}</dd></div>}
          {user.phone && <div className="flex flex-wrap justify-between gap-x-3 gap-y-1"><dt className="text-[var(--brand-muted)]">Téléphone</dt><dd>{user.phone.startsWith("+") ? user.phone : `+${user.phone}`}</dd></div>}
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1"><dt className="text-[var(--brand-muted)]">Compte créé le</dt><dd>{new Date(user.created_at).toLocaleDateString("fr-FR")}</dd></div>
        </dl>
        <SignOutForm action={signOutAction} />
        <nav aria-label="Accès rapides du compte" className="space-y-2">
          <h2 className="px-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[var(--brand-muted)]">Accès rapides</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <Link href="/compte/boutique" className="flex min-h-14 items-center justify-between rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-semibold text-[var(--brand-text)] transition hover:border-[var(--brand-accent)] hover:bg-[var(--brand-bg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)]">Ma boutique <span aria-hidden="true">›</span></Link>
            <Link href="/compte/commandes" className="flex min-h-14 items-center justify-between rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-semibold text-[var(--brand-text)] transition hover:border-[var(--brand-accent)] hover:bg-[var(--brand-bg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)]">Mes commandes <span aria-hidden="true">›</span></Link>
            <Link href="/compte/support" className="flex min-h-14 items-center justify-between rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-semibold text-[var(--brand-text)] transition hover:border-[var(--brand-accent)] hover:bg-[var(--brand-bg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)]">Assistance Revant <span aria-hidden="true">›</span></Link>
            <Link href="/compte/livraisons" className="flex min-h-14 items-center justify-between rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-semibold text-[var(--brand-text)] transition hover:border-[var(--brand-accent)] hover:bg-[var(--brand-bg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)]">Espace livreur <span aria-hidden="true">›</span></Link>
          </div>
        </nav>
        <nav aria-label="Autres paramètres du compte" className="space-y-1 border-t border-[var(--brand-border)] pt-4">
          <h2 className="mb-2 px-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[var(--brand-muted)]">Compte et préférences</h2>
          <Link href="/wallet" className="flex min-h-11 items-center justify-between rounded-lg px-3 py-2 text-sm text-[var(--brand-text)] transition hover:bg-[var(--brand-bg)]">Mon Wallet <span aria-hidden="true" className="text-[var(--brand-muted)]">›</span></Link>
          <Link href="/compte/notifications" className="flex min-h-11 items-center justify-between rounded-lg px-3 py-2 text-sm text-[var(--brand-text)] transition hover:bg-[var(--brand-bg)]">Notifications <span aria-hidden="true" className="text-[var(--brand-muted)]">›</span></Link>
          <Link href="/compte/blocages" className="flex min-h-11 items-center justify-between rounded-lg px-3 py-2 text-sm text-[var(--brand-text)] transition hover:bg-[var(--brand-bg)]">Comptes bloqués <span aria-hidden="true" className="text-[var(--brand-muted)]">›</span></Link>
          <Link href="/parametres" className="flex min-h-11 items-center justify-between rounded-lg px-3 py-2 text-sm text-[var(--brand-text)] transition hover:bg-[var(--brand-bg)]">Paramètres <span aria-hidden="true" className="text-[var(--brand-muted)]">›</span></Link>
          <Link href="/parametres#securite" className="flex min-h-11 items-center justify-between rounded-lg px-3 py-2 text-sm text-[var(--brand-text)] transition hover:bg-[var(--brand-bg)]">Confidentialité et données <span aria-hidden="true" className="text-[var(--brand-muted)]">›</span></Link>
          <Link href="/compte/suppression" className="flex min-h-11 items-center justify-between rounded-lg px-3 py-2 text-sm text-[var(--brand-text)] transition hover:bg-[var(--brand-bg)]">Suppression du compte <span aria-hidden="true" className="text-[var(--brand-muted)]">›</span></Link>
        </nav>
      </div>
    </div>
  );
}
