import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/server/auth/roles";
import { hasAal2, isTrustedSuperAdminDevice } from "@/server/auth/super-admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function AdminPremiumPage() {
  const user = await requireSuperAdmin();
  const authClient = await createSupabaseServerClient();
  if (!(await hasAal2(authClient)) || !(await isTrustedSuperAdminDevice(user.id))) redirect("/admin-connexion?reason=device");

  const admin = createSupabaseAdminClient();
  const [{ count: professionalCount, error: professionalError }, { count: premiumCount, error: premiumError }] = await Promise.all([
    admin.from("shops").select("id", { count: "exact", head: true }).eq("is_pro", true),
    admin.from("shops").select("id", { count: "exact", head: true }).eq("is_premium", true),
  ]);
  if (professionalError || premiumError) throw new Error("Impossible de charger les indicateurs Premium.");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-amber-700">Revant · Offres professionnelles</p>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-[#202939]">Premium</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#667085]">
          Espace réservé à la future gestion des boutiques professionnelles payantes, de leur mise en avant et de leurs avantages exclusifs.
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2">
        <article className="rounded-2xl border border-[#E8E3DC] bg-white p-5">
          <p className="text-xs font-semibold text-[#667085]">Boutiques professionnelles enregistrées</p>
          <p className="mt-2 text-3xl font-black tabular-nums text-[#202939]">{professionalCount ?? 0}</p>
          <p className="mt-1 text-xs text-[#667085]">Statut commercial professionnel (is_pro)</p>
        </article>
        <article className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5">
          <p className="text-xs font-semibold text-amber-900">Boutiques Premium enregistrées</p>
          <p className="mt-2 text-3xl font-black tabular-nums text-[#202939]">{premiumCount ?? 0}</p>
          <p className="mt-1 text-xs text-amber-900/70">Marqueur Premium actuel (is_premium)</p>
        </article>
      </section>

      <section className="rounded-2xl border border-dashed border-[#D9D2C8] bg-white p-6 sm:p-8">
        <h2 className="text-base font-bold text-[#202939]">Onglet créé — fonctionnalités à modéliser</h2>
        <p className="mt-2 text-sm leading-6 text-[#667085]">
          La structure de cet espace est déposée sans activer de vente, de paiement ou de changement automatique de statut. Nous définirons ensemble les offres, les tarifs, la durée, la mise en avant, les arrière-plans et les autres exclusivités avant d'activer ces fonctions.
        </p>
        <ul className="mt-4 grid gap-2 text-sm text-[#475467] sm:grid-cols-2">
          <li className="rounded-xl bg-[#F8F6F2] p-3">Gestion des offres professionnelles</li>
          <li className="rounded-xl bg-[#F8F6F2] p-3">Mise en avant des boutiques</li>
          <li className="rounded-xl bg-[#F8F6F2] p-3">Arrière-plans et habillages exclusifs</li>
          <li className="rounded-xl bg-[#F8F6F2] p-3">Suivi des abonnements et échéances</li>
        </ul>
      </section>
    </div>
  );
}
