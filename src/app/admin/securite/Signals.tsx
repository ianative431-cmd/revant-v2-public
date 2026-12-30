import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const labels = [
  ["decoy", "Accès aux leurres"],
  ["invalid", "Identifiants refusés"],
  ["limit", "Connexions limitées"],
  ["mfa", "Codes refusés"],
];

export default async function Signals() {
  const { data, error } = await createSupabaseAdminClient(AbortSignal.timeout(2500)).rpc("revant_security_summary");
  const counts = new Map(data?.map(row => [row.kind, row.hits]));
  return (
    <section className="team-sessions">
      <h2>Surveillance des accès</h2>
      <p>Heure en cours et 23 heures précédentes. Les compteurs regroupent les événements sans identifier les visiteurs.</p>
      {error || !data ? <p role="alert">Compteurs indisponibles.</p> : (
        <dl className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
          {labels.map(([key, label]) => (
            <div key={key}><dt>{label}</dt><dd className="text-2xl font-semibold">{counts.get(key) ?? 0}</dd></div>
          ))}
        </dl>
      )}
    </section>
  );
}
