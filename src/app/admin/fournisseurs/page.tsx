import { requireSuperAdmin } from "@/server/auth/roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupplier, reviewSupplier } from "./actions";

const fields = [
  ["name", "Nom", 120],
  ["category", "Catégorie", 80],
  ["description", "Produits et informations", 500],
  ["url", "Site HTTPS", 2048],
  ["whatsapp", "WhatsApp professionnel (+ indicatif)", 16],
  ["audit", "Audit et justificatifs", 500],
  ["delivery", "Conditions de livraison au Niger", 500],
] as const;
const results: Record<string, string> = {
  pending: "Fiche enregistrée en attente de validation. Elle est masquée aux vendeurs.",
  approved: "Fournisseur validé. Il figure dans la liste vendeur.",
  rejected: "Fournisseur refusé ou retiré. Il n’est pas visible.",
  invalid: "Vérifie les champs et confirme l'examen avant de valider.",
  error: "La modification a échoué. Recharge et réessaie.",
};
export default async function FournisseursAdminPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  await requireSuperAdmin();
  const { result } = await searchParams;
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("supplier_directory")
    .select("id,name,category,description,url,whatsapp,audit,delivery,status,reviewed_at")
    .order("created_at", { ascending: false });
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header><h1 className="text-2xl font-black">Fournisseurs</h1>
        <p className="mt-2 text-sm">Les fiches sont privées jusqu’à ta validation. Examine le contact, les justificatifs et le devis avant de publier.</p></header>
      {result && results[result] && <p role="status" className="rounded-xl border p-3 text-sm">{results[result]}</p>}
      {error && <p role="alert" className="rounded-xl border p-3 text-sm">Registre momentanément indisponible.</p>}
      <section className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-5">
        <h2 className="font-bold">Créer une fiche en attente</h2>
        <form action={createSupplier} className="mt-3 grid gap-3 sm:grid-cols-2">
          {fields.map(([name, label, max]) => (
            <label key={name} className="text-xs font-semibold">{label}
              <input name={name} type={name === "url" ? "url" : name === "whatsapp" ? "tel" : "text"}
                required={name !== "whatsapp"} maxLength={max} className="mt-1 block w-full rounded-lg border border-[var(--brand-border)] bg-[var(--brand-bg)] p-3 text-sm" />
            </label>
          ))}
          <button disabled={!!error} className="min-h-11 rounded-xl border p-3 font-bold">Enregistrer sans publier</button>
        </form>
      </section>
      <section className="space-y-3">
        <h2 className="font-bold">Fiches fournisseurs</h2>
        {!error && !data?.length && <p>Aucune fiche enregistrée.</p>}
        {data?.map(supplier => (
          <article key={supplier.id} className="space-y-3 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4">
            <h3 className="font-bold">{supplier.name} · {supplier.category}</h3>
            <p className="text-xs font-bold">{({ pending: "En attente", approved: "Validé", rejected: "Refusé / retiré" })[supplier.status]}</p>
            <p className="text-sm">{supplier.description}</p>
            <a href={supplier.url} target="_blank" rel="noopener noreferrer" className="block break-all text-sm underline">{supplier.url}</a>
            <p className="text-sm">WhatsApp : {supplier.whatsapp || "Non renseigné"}</p>
            <p className="text-sm">Audit : {supplier.audit}</p><p className="text-sm">Livraison : {supplier.delivery}</p>
            {supplier.reviewed_at && <p className="text-xs">Décision enregistrée : {supplier.reviewed_at.slice(0, 10)}</p>}
            {supplier.status === "pending" && <form action={reviewSupplier} className="space-y-2">
              <input type="hidden" name="id" value={supplier.id} /><input type="hidden" name="currentStatus" value="pending" /><input type="hidden" name="status" value="approved" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="reviewed" value="yes" required /> J’ai convenu des conditions et vérifié la fiche.</label>
              <button type="submit" className="min-h-11 rounded-xl border p-3 font-bold">Valider et publier</button>
            </form>}
            {supplier.status !== "rejected" && <form action={reviewSupplier}>
              <input type="hidden" name="id" value={supplier.id} /><input type="hidden" name="currentStatus" value={supplier.status} /><input type="hidden" name="status" value="rejected" />
              <button type="submit" className="min-h-11 rounded-xl border p-3 text-sm">{supplier.status === "approved" ? "Retirer de la liste" : "Refuser"}</button>
            </form>}
          </article>
        ))}
      </section>
    </div>
  );
}
