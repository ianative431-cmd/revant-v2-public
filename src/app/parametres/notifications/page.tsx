import Link from "next/link";
import BottomNav from "@/components/layout/BottomNav";
import SiteHeader from "@/components/layout/SiteHeader";
import NotificationPreferences from "@/components/native/NotificationPreferences";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { getCurrentUserRoles } from "@/server/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PhoneNotificationSettingsPage() {
  const user = await requireUserWithLegalConsent();
  const [roles, supabase] = await Promise.all([getCurrentUserRoles(), createSupabaseServerClient()]);
  const { data: driverProfile } = await supabase.from("drivers").select("id").eq("user_id", user.id).eq("status", "active").maybeSingle();

  return (
    <div className="min-h-screen bg-brand-bg pb-32 text-brand-text">
      <SiteHeader hideSearch />
      <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-20 sm:px-6">
        <Link href="/parametres" className="text-sm text-brand-muted underline">← Paramètres</Link>
        <header className="mb-6 mt-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-accent">REVANT</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Alertes sur le téléphone</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-brand-muted">Les alertes autorisées apparaissent dans le système de notifications de ton téléphone, même lorsque Revant est fermé. Revant ne propose pas de boîte de réception pour les messages de notification.</p>
        </header>
        <NotificationPreferences roles={roles} isDriver={Boolean(driverProfile)} />
      </main>
      <BottomNav />
    </div>
  );
}
