import { redirect } from "next/navigation";
import { loadOwner } from "@/server/auth/owner";
import Activation from "./Activation";
export const dynamic = "force-dynamic";
export default async function ActivateOwner() {
  const owner = await loadOwner();
  if (!owner || owner.version !== undefined) redirect("/revant-maitre");
  return (
    <main className="revant-super-admin-auth flex min-h-screen items-center justify-center px-5 py-10">
      <section className="w-full max-w-md">
        <h1 className="text-2xl font-semibold">Activer mon accès Super Admin</h1>
        <p className="my-4 text-sm">
          Cette vérification unique protège ton compte. Ensuite, seuls ton nom, ton prénom et ta clé seront
          demandés.
        </p>
        <Activation />
      </section>
    </main>
  );
}
