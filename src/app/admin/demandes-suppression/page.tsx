import { erasureDeadline } from "@/content/legal/contact";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/server/auth/roles";
import { isId } from "@/server/services/payments/sandbox.mjs";

const path = "/admin/demandes-suppression";
function privacyAdmin() {
  return createSupabaseAdminClient() as unknown as SupabaseClient;
}
async function review(form: FormData) {
  "use server";
  const user = await requireSuperAdmin();
  const id = String(form.get("requestId"));
  if (!isId(id) || form.get("ack") !== "on") redirect(path + "?changed=1");
  const { data } = await privacyAdmin()
    .from("privacy_requests")
    .update({ status: "reviewing", reviewed_by: user.id, reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "requested")
    .select("id")
    .maybeSingle();
  revalidatePath(path);
  redirect(data ? path : path + "?changed=1");
}
export default async function Requests({
  searchParams,
}: {
  searchParams: Promise<{ changed?: string; page?: string }>;
}) {
  await requireSuperAdmin();
  const { changed, page } = await searchParams;
  const start = page && /^\d{1,6}$/.test(page) ? Math.max(Number(page) - 1, 0) * 40 : 0;
  const { data, error, count } = await privacyAdmin()
    .from("privacy_requests")
    .select("id,user_id,status,created_at,reviewed_at", { count: "exact" })
    .order("created_at")
    .range(start, start + 39);
  return (
    <section className="mx-auto max-w-4xl space-y-4 text-sm">
      <header>
        <h1 className="text-2xl font-bold">Demandes de suppression</h1>
        <p className="mt-2">
          Vérifie chaque demande dès réception. Le délai de 14 jours commence à la vérification. La prise en
          charge met fin à l’annulation en libre-service. Elle ne supprime aucune donnée.
        </p>
      </header>
      <details className="rounded-2xl border p-4" data-inline-section="">
        <summary className="cursor-pointer font-semibold">Étapes de traitement</summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5">
          <li>
            Vérifier le compte dans le registre interne et confirmer la réception et le délai au titulaire.
          </li>
          <li>
            Résoudre les opérations en cours et isoler les seules données dont la conservation est justifiée.
          </li>
          <li>
            Faire supprimer les contenus, les fichiers, les accès et l’identité par la personne habilitée. La
            demande disparaît une fois l’identité supprimée.
          </li>
          <li>
            Confirmer le traitement au titulaire et expliquer les éventuelles obligations de conservation.
          </li>
        </ol>
      </details>
      {changed && (
        <p role="alert">
          La demande a changé ou le traitement est indisponible. Vérifie la liste avant de poursuivre.
        </p>
      )}
      {error ? (
        <p role="alert">Impossible de charger les demandes.</p>
      ) : !data?.length ? (
        <p>Aucune demande sur cette page.</p>
      ) : (
        data.map((r) => (
          <article className="space-y-3 rounded-2xl border border-current/15 p-5" key={r.id}>
            <h2 className="font-bold">
              {r.status === "reviewing" ? "En traitement" : "À prendre en charge"} ·{" "}
              {r.id.slice(0, 8).toUpperCase()}
            </h2>
            <p>
              Reçue le {new Date(r.created_at).toLocaleString("fr-FR", { timeZone: "Africa/Niamey" })} (Niger)
            </p>
            {r.status === "reviewing" && r.reviewed_at && (
              <p className="font-bold">À traiter au plus tard le {erasureDeadline(r.reviewed_at)}.</p>
            )}
            <details data-inline-section="">
              <summary className="cursor-pointer">Identifiant du titulaire</summary>
              <code className="break-all">{r.user_id}</code>
            </details>
            {r.status === "requested" && (
              <form className="flex flex-wrap items-center gap-3" action={review}>
                <input type="hidden" name="requestId" value={r.id} />
                <label>
                  <input type="checkbox" name="ack" required /> J’ai vérifié le titulaire et je prends en
                  charge ce dossier
                </label>
                <button className="min-h-11 rounded-xl border px-4 font-bold">Commencer le traitement</button>
              </form>
            )}
          </article>
        ))
      )}
      <nav className="flex gap-4">
        {start > 0 && <a href={path + "?page=" + start / 40}>Précédent</a>}
        {(count ?? 0) > start + 40 && <a href={path + "?page=" + (start / 40 + 2)}>Suivant</a>}
      </nav>
    </section>
  );
}
