import { redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import AccountHeader from "@/components/account/AccountHeader";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getShopByOwnerId } from "@/server/shops/shops";

export default async function FournisseursPage() {
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const shop = await getShopByOwnerId(supabase, user.id);
  if (!shop) redirect("/boutiques/creer");

  const { data, error } = await supabase.from("supplier_directory")
    .select("id,name,category,description,url,audit,delivery,status")
    .eq("status", "approved").order("category").order("name");
  const entries = error ? [] : data ?? [];
  const groups = [...new Set(entries.map(entry => entry.category))]
    .map(category => ({ category, entries: entries.filter(entry => entry.category === category) }));

  return (
    <main className="desk narrow">
      <AccountHeader title="Fournisseurs" back="/compte/boutique" />
      <section className="desk-card space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-[var(--brand-accent-text)]">Approvisionnement</p>
        <h2 className="desk-title">Trouve des partenaires pour ta boutique</h2>
        <p className="text-sm leading-relaxed text-[var(--brand-muted)]">
          Liens externes pour acheter en gros et organiser le transport vers le Niger.
          Revant ne traite pas ces paiements et ne garantit ni le fournisseur, ni les produits, ni la livraison.
        </p>
      </section>

      {error ? <p role="alert" className="desk-card mt-4 text-sm">La liste est momentanément indisponible.</p>
        : groups.length === 0 && <p className="desk-card mt-4 text-sm">Aucun fournisseur validé pour le moment. Les partenaires seront ajoutés après examen.</p>}

      {groups.map((group, index) => (
        <section key={group.category} className="mt-5" aria-labelledby={`supplier-group-${index}`}>
          <div className="desk-heading">
            <h2 id={`supplier-group-${index}`}>{group.category}</h2>
          </div>
          <div className="space-y-3">
            {group.entries.map((supplier) => (
              <article key={supplier.url} className="desk-card space-y-3">
                <h3 className="text-base font-extrabold">{supplier.name}</h3>
                <p className="text-sm text-[var(--brand-muted)]">{supplier.description}</p>
                <dl className="space-y-2 text-xs leading-relaxed">
                  <div>
                    <dt className="font-bold">Vérification</dt>
                    <dd className="text-[var(--brand-muted)]">{supplier.audit}</dd>
                  </div>
                  <div>
                    <dt className="font-bold">Livraison au Niger</dt>
                    <dd className="text-[var(--brand-muted)]">{supplier.delivery}</dd>
                  </div>
                </dl>
                <a href={supplier.url} target="_blank" rel="noopener noreferrer" className="desk-button w-full sm:w-auto" aria-label={`Visiter ${supplier.name} (site externe)`}>
                  Visiter le fournisseur <ArrowUpRight size={17} aria-hidden="true" />
                </a>
              </article>
            ))}
          </div>
        </section>
      ))}
      <aside className="desk-card mt-5 space-y-2">
        <h2 className="desk-title">Avant de commander</h2>
        <p className="text-sm leading-relaxed text-[var(--brand-muted)]">
          Demande un échantillon, le rapport d’audit à jour et un devis complet (transport, droits et taxes compris).
          Vérifie les certificats du produit choisi. Utilise si possible une commande protégée et évite les paiements sur un compte personnel.
        </p>
        <p className="text-xs text-[var(--brand-muted)]">Les informations et conditions des fournisseurs peuvent évoluer.</p>
      </aside>
    </main>
  );
}
