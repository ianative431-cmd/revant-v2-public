import { redirect } from "next/navigation";
import { loadOwner } from "@/server/auth/owner";
import { hasEnrollment } from "@/server/auth/owner-google";
import Activation from "./Activation";
export const dynamic = "force-dynamic";

export default async function ActivateOwner({
  searchParams,
}: {
  searchParams: Promise<{ google?: string }>;
}) {
  const owner = await loadOwner();
  if (!owner || owner.version !== undefined) redirect("/revant-maitre");
  const verified = await hasEnrollment(owner);
  const { google } = await searchParams;
  return (
    <main className="revant-super-admin-auth flex min-h-screen items-center justify-center px-5 py-10">
      <section className="w-full max-w-md">
        <p className="text-xs font-semibold uppercase tracking-[.2em]">Revant · Super Admin</p>
        <h1 className="mt-3 mb-5 text-2xl font-semibold">
          {verified ? "Créer mon accès" : "Activer mon accès"}
        </h1>
        {verified ? (
          <Activation />
        ) : (
          <div className="space-y-5 rounded-3xl border p-5">
            <p>
              Choisis le compte Google déjà associé à Revant. Cette vérification sert une seule fois à créer
              ta clé.
            </p>
            {google && (
              <p className="text-sm" role="alert">
                {google === "limit"
                  ? "Trop de tentatives. Réessaie dans 15 minutes."
                  : "Vérification interrompue. Réessaie dans le même navigateur avec le compte Google associé."}
              </p>
            )}
            <a
              href="/revant-maitre/activation/google?start=1"
              className="flex min-h-12 items-center justify-center gap-3 rounded-xl bg-white px-3 py-3 font-semibold"
              style={{ color: "#191a19" }}
            >
              Continuer avec Google
            </a>
            <p className="text-sm">Ensuite, connecte-toi avec ton nom, ton prénom et ta clé.</p>
          </div>
        )}
      </section>
    </main>
  );
}
