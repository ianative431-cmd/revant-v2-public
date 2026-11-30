import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/server/auth/roles";
import CategoryImageForm from "../CategoryImageForm";

export const dynamic = "force-dynamic";

export default async function AdminCategoryImagesPage() {
  await requireSuperAdmin();
  const admin = createSupabaseAdminClient();
  const { data: categories, error } = await admin.from("categories")
    .select("id,name,slug,description,image_url,is_active,sort_order")
    .order("sort_order", { ascending: true }).order("name", { ascending: true });
  if (error) throw new Error("Impossible de charger les catégories.");

  const withImage = (categories ?? []).filter((category) => Boolean(category.image_url)).length;
  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <header className="space-y-2">
        <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#803e2f]">Configuration · Super Admin</p>
        <h1 className="text-2xl font-semibold tracking-tight text-[#1f1d20]">Images des catégories</h1>
        <p className="max-w-2xl text-sm leading-6 text-black/55">Gère les visuels affichés dans les catégories de la marketplace. Les changements sont enregistrés dans Supabase et répercutés sur les pages publiques.</p>
        <div className="flex flex-wrap gap-2 pt-1 text-xs">
          <span className="rounded-full bg-white px-3 py-1.5 text-black/65">{categories?.length ?? 0} catégories</span>
          <span className="rounded-full bg-[#e8f1e8] px-3 py-1.5 text-[#37613c]">{withImage} avec image</span>
          <span className="rounded-full bg-[#f3eee9] px-3 py-1.5 text-[#803e2f]">{(categories?.length ?? 0) - withImage} sans image</span>
        </div>
      </header>
      <div className="grid gap-4">
        {(categories ?? []).map((category) => (
          <article key={category.id} className="rounded-2xl border border-black/[.06] bg-white p-4 shadow-[0_8px_30px_rgba(31,29,32,.035)] sm:p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div><h2 className="text-base font-semibold text-[#1f1d20]">{category.name}</h2><p className="mt-1 text-xs text-black/40">/{category.slug} · Ordre {category.sort_order}</p></div>
              <span className={category.is_active ? "rounded-full bg-[#e8f1e8] px-2.5 py-1 text-[10px] font-semibold text-[#37613c]" : "rounded-full bg-black/5 px-2.5 py-1 text-[10px] font-semibold text-black/45"}>{category.is_active ? "Publiée" : "Désactivée"}</span>
            </div>
            <CategoryImageForm categoryId={category.id} categoryName={category.name} imageUrl={category.image_url} />
          </article>
        ))}
      </div>
      <p className="text-xs leading-5 text-black/40">Accès réservé au Super Admin avec authentification renforcée. Les images sont envoyées côté serveur ; aucune clé privilégiée n’est transmise au navigateur.</p>
    </section>
  );
}
