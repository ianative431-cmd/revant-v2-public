import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/server/auth/session";
import AcceptAdminTeamInviteButton from "./AcceptAdminTeamInviteButton";
import { ShieldCheck, MailCheck, LockKeyhole } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Invitation à rejoindre une équipe Revant",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type PageProps = { searchParams: Promise<{ token?: string }> };
const TOKEN_RE = /^[a-f0-9]{64}$/i;

export default async function AcceptAdminTeamInvitePage({ searchParams }: PageProps) {
  const { token = "" } = await searchParams;
  const user = await getCurrentUser();

  if (!TOKEN_RE.test(token)) {
    return <main className="mx-auto flex min-h-screen max-w-xl items-center px-5 py-12"><section className="w-full space-y-3 rounded-2xl border border-[#EAECF0] bg-white p-6 shadow-sm"><h1 className="text-lg font-bold">Lien d’invitation invalide</h1><p className="text-sm text-[#667085]">Ce lien est incomplet ou incorrect. Demande à l’administrateur de ton équipe de générer une nouvelle invitation.</p><Link href="/" className="inline-flex rounded-lg border border-[#D0D5DD] px-4 py-2.5 text-xs font-semibold">Retour à Revant</Link></section></main>;
  }

  if (!user) {
    return <main className="mx-auto flex min-h-screen max-w-xl items-center px-5 py-12"><section className="w-full space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-6 shadow-sm">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-[#F4F5F7] text-[#475467]"><MailCheck size={22}/></span>
      <h1 className="text-lg font-bold">Invitation à rejoindre une équipe Revant</h1>
      <p className="text-sm leading-relaxed text-[#667085]">Connecte-toi à ton compte Revant ou crée ton compte avec l’adresse e-mail qui a reçu cette invitation. Vérifie cette adresse, puis rouvre le même lien pour accepter l’accès.</p>
      <div className="flex flex-wrap gap-2"><Link href="/connexion" className="inline-flex rounded-lg bg-[#FF914D] px-4 py-2.5 text-xs font-bold text-white">Se connecter</Link><Link href="/inscription" className="inline-flex rounded-lg border border-[#D0D5DD] px-4 py-2.5 text-xs font-semibold px-4 py-2.5 text-xs font-semibold">Créer un compte</Link></div>
      <p className="text-[11px] text-[#667085]">Le lien expire après 24 heures et ne peut être utilisé qu’une seule fois.</p>
    </section></main>;
  }

  return <main className="mx-auto flex min-h-screen max-w-xl items-center px-5 py-12"><section className="w-full space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-6 shadow-sm">
    <span className="grid h-12 w-12 place-items-center rounded-full bg-[#F5FBF7] text-[#167447]"><ShieldCheck size={22}/></span>
    <h1 className="text-lg font-bold">Accepter l’invitation Admin</h1>
    <p className="text-sm leading-relaxed text-[#667085]">Tu es connecté avec <strong className="text-[#344054]">{user.email ?? "ton compte Revant"}</strong>. L’accès sera activé uniquement si cette adresse correspond à celle de l’invitation et si elle est vérifiée.</p>
    <div className="flex items-start gap-2 rounded-lg bg-[#F4F5F7] p-3 text-[11px] leading-relaxed text-[#475467]"><LockKeyhole size={15} className="mt-0.5 shrink-0"/>Tu conserveras ton propre compte, ton mot de passe et ta session. Tu ne recevras aucun accès Super Admin ni permission financière.</div>
    <AcceptAdminTeamInviteButton token={token}/>
  </section></main>;
}
