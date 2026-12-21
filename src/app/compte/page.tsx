import OfficialBadge from "@/components/OfficialBadge";
import {officialTier} from "@/server/official";
import AccountHeader from "@/components/account/AccountHeader";
import { Settings, Store, Truck, Package, LifeBuoy, Tags, ReceiptText } from "lucide-react";
import BottomNav from "@/components/layout/BottomNav";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { signOutAction } from "../(auth)/actions";
import Link from "next/link";
import AvatarUploader from "@/components/profile/AvatarUploader";
import SignOutForm from "@/components/native/SignOutForm";

const quickLinks = [
  ["Ma boutique", "/compte/boutique", Store],
  ["Mes annonces", "/compte/boutique/produits", Tags],
  ["Mes commandes", "/compte/commandes", Package],
  ["Livraisons", "/compte/livraisons?vue=achats", Truck],
  ["Mes reçus", "/compte/recus", ReceiptText],
  ["Assistance Revant", "/compte/support", LifeBuoy],
] as const;
const accountLinks = [
  { href: "/compte/equipes", title: "Mes équipes", description: "Invitations et stocks des boutiques Pro" },
  { href: "/messages", title: "Messages", description: "Retrouver vos conversations" },
  { href: "/wallet", title: "Mon Wallet", description: "Consulter votre espace portefeuille" },
  { href: "/compte/notifications", title: "Notifications", description: "Gérer vos alertes" },
  { href: "/compte/blocages", title: "Comptes bloqués", description: "Gérer les comptes masqués" },
  { href: "/parametres", title: "Paramètres", description: "Personnaliser votre expérience" },
  {
    href: "/parametres#securite",
    title: "Confidentialité et données",
    description: "Consulter les options de confidentialité",
  },
];

export default async function ComptePage() {
  const user = await requireUserWithLegalConsent();
  const tier = await officialTier("profile_id",user.id);
  const createdAt = new Date(user.created_at);
  const createdAtLabel = Number.isNaN(createdAt.getTime())
    ? "Date indisponible"
    : createdAt.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });

  return (
    <>
      <main className="desk narrow">
        <div className="space-y-5">
          <AccountHeader title="Mon profil" back="/">
            <Link aria-label="Paramètres" className="desk-icon" href="/parametres">
              <Settings size={20} />
            </Link>
          </AccountHeader>
          <nav aria-label="Mes espaces" className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {quickLinks.map(([label, path, Icon]) => (
              <Link className="desk-card flex flex-col gap-2 text-sm font-bold" key={path} href={path}>
                <span className="desk-mark">
                  <Icon size={20} />
                </span>
                {label}
              </Link>
            ))}
          </nav>
          <section
            aria-labelledby="profile-card-title"
            className="overflow-hidden rounded-[26px] border border-[var(--brand-border)] bg-[var(--brand-surface)] shadow-sm"
          >
            <div className="flex flex-col items-center gap-3 px-5 pb-5 pt-6 text-center sm:px-7 sm:pt-7">
              {tier && tier !== "simple" && <strong>Compte {tier==="pro"?"Pro":"certifié"}<OfficialBadge tier={tier}/></strong>}
              <AvatarUploader
                initialAvatarUrl={(user.user_metadata?.avatar_url as string | undefined) ?? null}
                email={user.email}
                phone={user.phone}
              />
              <div className="-mt-3 space-y-1">
                <h2 id="profile-card-title" className="text-lg font-extrabold">
                  Photo de profil
                </h2>
                <p className="text-xs leading-5 text-[var(--brand-muted)]">
                  Jusqu’à 20 Mo. Recadrage et compression automatiques.
                </p>
              </div>
            </div>

            <div className="border-t border-[var(--brand-border)] bg-[var(--brand-bg)]/65 px-5 py-5 sm:px-7">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-sm font-extrabold">Informations du compte</h2>
                <span className="rounded-full border border-[var(--brand-border)] bg-[var(--brand-surface)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[var(--brand-muted)]">
                  Profil
                </span>
              </div>
              <dl className="grid gap-2 sm:grid-cols-2">
                {user.email && (
                  <div className="min-w-0 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-3">
                    <dt className="mb-1 text-xs font-medium text-[var(--brand-muted)]">Adresse e-mail</dt>
                    <dd className="break-all text-sm font-semibold">{user.email}</dd>
                  </div>
                )}
                {user.phone && (
                  <div className="min-w-0 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-3">
                    <dt className="mb-1 text-xs font-medium text-[var(--brand-muted)]">Téléphone</dt>
                    <dd className="break-all text-sm font-semibold">
                      {user.phone.startsWith("+") ? user.phone : `+${user.phone}`}
                    </dd>
                  </div>
                )}
                <div className="min-w-0 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-3 sm:col-span-2">
                  <dt className="mb-1 text-xs font-medium text-[var(--brand-muted)]">Membre depuis</dt>
                  <dd className="text-sm font-semibold">{createdAtLabel}</dd>
                </div>
              </dl>
            </div>
            <div className="px-5 py-4 sm:px-7">
              <SignOutForm action={signOutAction} />
            </div>
          </section>

          <section
            aria-labelledby="account-settings-title"
            className="overflow-hidden rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)]"
          >
            <div className="border-b border-[var(--brand-border)] px-4 py-4 sm:px-5">
              <h2 id="account-settings-title" className="text-base font-extrabold">
                Compte et préférences
              </h2>
              <p className="mt-1 text-xs text-[var(--brand-muted)]">
                Gérez vos réglages et vos informations personnelles.
              </p>
            </div>
            <nav aria-label="Compte et préférences" className="divide-y divide-[var(--brand-border)]">
              {accountLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--brand-bg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--brand-text)] sm:px-5"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{item.title}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-[var(--brand-muted)]">
                      {item.description}
                    </span>
                  </span>
                  <span aria-hidden="true" className="shrink-0 text-lg text-[var(--brand-muted)]">
                    ›
                  </span>
                </Link>
              ))}
            </nav>
          </section>

          <section
            aria-labelledby="account-danger-title"
            className="rounded-2xl border border-red-200/70 bg-[var(--brand-surface)] p-4 sm:p-5"
          >
            <h2 id="account-danger-title" className="text-sm font-bold text-red-700">
              Zone sensible
            </h2>
            <p className="mt-1 text-xs leading-5 text-[var(--brand-muted)]">
              La suppression du compte est une action définitive. Consultez les informations avant de
              continuer.
            </p>
            <Link
              href="/compte/suppression"
              className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              Suppression du compte
            </Link>
          </section>
        </div>
      </main>
      <BottomNav />
    </>
  );
}
