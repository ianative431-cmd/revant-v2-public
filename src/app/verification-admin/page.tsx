import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminForMfa } from "@/server/auth/roles";
import Verification from "./Verification";

export default async function VerifyPage({ searchParams }: {
  searchParams: Promise<{ purpose?: string }>;
}) {
  await requireAdminForMfa();
  const db = await createSupabaseServerClient();
  const { data, error } = await db.auth.mfa.listFactors();
  const ids = data?.totp.map(f => f.id) ?? [];
  const unavailable = error || (!ids.length && data?.all.some(f => f.status === "verified"));
  return (
    <main className="mx-auto w-full max-w-md px-6 py-16">
      <h1 className="text-2xl font-bold">Vérification en deux étapes</h1>
      {unavailable
        ? <p role="alert">Facteur indisponible. Contacte le responsable des accès.</p>
        : <Verification ids={ids} emergency={(await searchParams).purpose === "emergency"} />}
    </main>
  );
}
