import Image from "next/image";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/server/auth/roles";
import { createCategoryAction, toggleCategoryStatusAction, updateCategoryAction } from "@/server/admin/category-actions";

export const dynamic="force-dynamic";

type CategoryRow={id:string;name:string;slug:string;description:string|null;image_url:string|null;is_active:boolean;parent_id:string|null;sort_order:number;created_at:string};

function Field({label,name,defaultValue="",type="text",required=false,maxLength}:{label:string;name:string;defaultValue?:string|number;type?:"text"|"url"|"number";required?:boolean;maxLength?:number}){
 return <label className="block space-y-1.5"><span className="text-xs font-semibold text-[var(--sa-text)]">{label}</span><input className="sa-filter-input w-full" name={name} type={type} defaultValue={defaultValue} required={required} maxLength={maxLength} /></label>;
}

export default async function AdminCategoriesPage(){
 await requirePermission("catalog.manage");
 const admin=createSupabaseAdminClient();
 const {data,error}=await admin.from("categories").select("id,name,slug,description,image_url,is_active,parent_id,sort_order,created_at").order("sort_order",{ascending:true}).order("name",{ascending:true}).limit(500);
 if(error)throw new Error("Impossible de charger les catégories du catalogue.");
 const categories=(data??[]) as CategoryRow[];
 const byId=new Map(categories.map(category=>[category.id,category.name]));
 return <section className="revant-admin-categories space-y-6">
  <header className="sa-page-heading"><h1>Catalogue et catégories</h1><p>Organise les catégories visibles dans le catalogue Revant. Les changements sont journalisés et les catégories sont désactivées plutôt que supprimées.</p></header>
  <div className="grid gap-5 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.5fr)]">
   <section className="sa-panel rounded-2xl border p-5">
    <h2 className="text-base font-bold">Ajouter une catégorie</h2>
    <p className="mt-1 text-xs text-[var(--sa-muted)]">Les champs marqués d’un astérisque sont obligatoires.</p>
    <form action={createCategoryAction} className="mt-5 space-y-4">
     <Field label="Nom *" name="name" required maxLength={80}/>
     <Field label="Slug (généré depuis le nom si vide)" name="slug" maxLength={90}/>
     <label className="block space-y-1.5"><span className="text-xs font-semibold">Description</span><textarea name="description" maxLength={600} rows={3} className="sa-filter-input min-h-24 w-full py-2.5" /></label>
     <Field label="URL de l’image (HTTPS)" name="imageUrl" type="url"/>
     <label className="block space-y-1.5"><span className="text-xs font-semibold">Catégorie parente</span><select name="parentId" defaultValue="" className="sa-filter-input w-full"><option value="">Aucune — catégorie principale</option>{categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
     <Field label="Ordre d’affichage" name="sortOrder" type="number" defaultValue={categories.length*10}/>
     <button type="submit" className="sa-primary-button w-full rounded-xl px-4 py-3 text-sm font-bold">Créer la catégorie</button>
    </form>
   </section>
   <section className="space-y-3">
    <div className="flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-base font-bold">Catégories enregistrées</h2><p className="mt-1 text-xs text-[var(--sa-muted)]">{categories.length} catégorie{categories.length>1?"s":""} chargée{categories.length>1?"s":""} · maximum 500 affichées</p></div></div>
    {categories.length===0?<p className="sa-panel rounded-2xl border p-6 text-sm text-[var(--sa-muted)]">Aucune catégorie enregistrée.</p>:categories.map(category=><article key={category.id} className="sa-panel rounded-2xl border p-4 sm:p-5">
     <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-3">{category.image_url?<Image src={category.image_url} alt="" width={48} height={48} unoptimized className="h-12 w-12 shrink-0 rounded-xl border object-cover"/>:<div aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border bg-[var(--sa-bg)] text-[var(--sa-muted)]">IMG</div>}<div className="min-w-0"><h3 className="truncate text-sm font-bold">{category.name}</h3><p className="truncate text-xs text-[var(--sa-muted)]">/{category.slug} · {category.parent_id?byId.get(category.parent_id)??"Parent inconnu":"Catégorie principale"}</p></div></div><span className={"rounded-full px-3 py-1 text-[11px] font-semibold "+(category.is_active?"bg-emerald-50 text-emerald-800":"bg-neutral-100 text-neutral-700")}>{category.is_active?"Active":"Désactivée"}</span></div>
     <form action={updateCategoryAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="categoryId" value={category.id}/>
      <Field label="Nom" name="name" defaultValue={category.name} required maxLength={80}/>
      <Field label="Slug" name="slug" defaultValue={category.slug} maxLength={90}/>
      <label className="block space-y-1.5 sm:col-span-2"><span className="text-xs font-semibold">Description</span><textarea name="description" defaultValue={category.description??""} maxLength={600} rows={2} className="sa-filter-input min-h-20 w-full py-2.5"/></label>
      <Field label="URL de l’image (HTTPS)" name="imageUrl" type="url" defaultValue={category.image_url??""}/>
      <label className="block space-y-1.5"><span className="text-xs font-semibold">Catégorie parente</span><select name="parentId" defaultValue={category.parent_id??""} className="sa-filter-input w-full"><option value="">Aucune — catégorie principale</option>{categories.filter(item=>item.id!==category.id).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <Field label="Ordre d’affichage" name="sortOrder" type="number" defaultValue={category.sort_order}/>
      <div className="flex flex-wrap items-end gap-2 sm:col-span-2"><button type="submit" className="sa-primary-button rounded-lg px-4 py-2.5 text-xs font-bold">Enregistrer</button></div>
     </form>
     <form action={toggleCategoryStatusAction} className="mt-3 border-t border-[var(--sa-border)] pt-3"><input type="hidden" name="categoryId" value={category.id}/><input type="hidden" name="nextActive" value={category.is_active?"false":"true"}/><button type="submit" className="sa-outline-button">{category.is_active?"Désactiver":"Réactiver"} la catégorie</button></form>
    </article>)}
   </section>
  </div>
 </section>;
}
