"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/server/auth/roles";

const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function slugify(value:string){
 return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim()
  .replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,90);
}
function readPayload(formData:FormData){
 const name=String(formData.get("name")??"").trim();
 const rawSlug=String(formData.get("slug")??"").trim();
 const slug=slugify(rawSlug||name);
 const description=String(formData.get("description")??"").trim();
 const imageUrl=String(formData.get("imageUrl")??"").trim();
 const parentRaw=String(formData.get("parentId")??"").trim();
 const sortOrderRaw=String(formData.get("sortOrder")??"0").trim();
 const sortOrder=Number(sortOrderRaw);
 if(name.length<2||name.length>80)throw new Error("Le nom doit contenir entre 2 et 80 caractères.");
 if(!slug||slug.length>90||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw new Error("Le slug est invalide. Utilise des lettres, chiffres et tirets.");
 if(description.length>600)throw new Error("La description ne peut pas dépasser 600 caractères.");
 if(!Number.isInteger(sortOrder)||sortOrder<0||sortOrder>9999)throw new Error("L’ordre doit être un nombre entier entre 0 et 9 999.");
 if(parentRaw&&!UUID_RE.test(parentRaw))throw new Error("La catégorie parente est invalide.");
 if(imageUrl){
  let parsed:URL;
  try{parsed=new URL(imageUrl);}catch{throw new Error("L’adresse de l’image n’est pas une URL valide.");}
  if(parsed.protocol!=="https:")throw new Error("L’image doit utiliser une adresse HTTPS.");
 }
 return {name,slug,description:description||null,image_url:imageUrl||null,parent_id:parentRaw||null,sort_order:sortOrder};
}
async function validateParent(admin:ReturnType<typeof createSupabaseAdminClient>,parentId:string|null,categoryId?:string){
 if(!parentId)return;
 const {data,error}=await admin.from("categories").select("id,parent_id");
 if(error)throw new Error("Impossible de vérifier la hiérarchie des catégories.");
 const byId=new Map((data??[]).map(row=>[row.id,row.parent_id]));
 if(!byId.has(parentId))throw new Error("La catégorie parente sélectionnée n’existe plus.");
 const visited=new Set<string>();
 let cursor:string|null=parentId;
 while(cursor){
  if(cursor===categoryId)throw new Error("Cette hiérarchie créerait une boucle entre catégories.");
  if(visited.has(cursor))throw new Error("Une boucle existe déjà dans la hiérarchie. Corrige-la avant de continuer.");
  visited.add(cursor);
  cursor=byId.get(cursor)??null;
 }
}
async function ensureUniqueSlug(admin:ReturnType<typeof createSupabaseAdminClient>,slug:string,categoryId?:string){
 let query=admin.from("categories").select("id").eq("slug",slug);
 if(categoryId)query=query.neq("id",categoryId);
 const {data,error}=await query.maybeSingle();
 if(error)throw new Error("Impossible de vérifier l’unicité du slug.");
 if(data)throw new Error("Ce slug est déjà utilisé par une autre catégorie.");
}
async function recordCategoryAction(admin:ReturnType<typeof createSupabaseAdminClient>,actorId:string,action:"create"|"update",categoryId:string,metadata:Record<string,string|number|boolean|null>){
 const {error}=await admin.from("admin_actions").insert({
  admin_id:actorId,action,target_type:"category",target_id:categoryId,
  reason:action==="create"?"Création d’une catégorie du catalogue":"Modification d’une catégorie du catalogue",
  metadata
 });
 if(error)throw new Error("La modification a été enregistrée, mais son journal administratif n’a pas pu être confirmé. Vérifie le journal avant une nouvelle tentative.");
}

export async function createCategoryAction(formData:FormData):Promise<void>{
 const actor=await requirePermission("catalog.manage");
 const admin=createSupabaseAdminClient();
 const payload=readPayload(formData);
 await validateParent(admin,payload.parent_id);
 await ensureUniqueSlug(admin,payload.slug);
 const {data,error}=await admin.from("categories").insert({...payload,is_active:true}).select("id").single();
 if(error)throw new Error("Impossible de créer la catégorie. Vérifie les champs et réessaie.");
 await recordCategoryAction(admin,actor.id,"create",data.id,{name:payload.name,slug:payload.slug,parent_id:payload.parent_id});
 revalidatePath("/admin/categories");
 revalidatePath("/");
}

export async function updateCategoryAction(formData:FormData):Promise<void>{
 const actor=await requirePermission("catalog.manage");
 const categoryId=String(formData.get("categoryId")??"").trim();
 if(!UUID_RE.test(categoryId))throw new Error("Catégorie invalide.");
 const admin=createSupabaseAdminClient();
 const payload=readPayload(formData);
 await validateParent(admin,payload.parent_id,categoryId);
 await ensureUniqueSlug(admin,payload.slug,categoryId);
 const {data,error}=await admin.from("categories").update(payload).eq("id",categoryId).select("id").maybeSingle();
 if(error||!data)throw new Error("Impossible de modifier cette catégorie. Elle a peut-être été supprimée ou tes droits ont changé.");
 await recordCategoryAction(admin,actor.id,"update",categoryId,{name:payload.name,slug:payload.slug,parent_id:payload.parent_id});
 revalidatePath("/admin/categories");
 revalidatePath("/");
}

export async function toggleCategoryStatusAction(formData:FormData):Promise<void>{
 const actor=await requirePermission("catalog.manage");
 const categoryId=String(formData.get("categoryId")??"").trim();
 const nextActive=String(formData.get("nextActive")??"");
 if(!UUID_RE.test(categoryId)||(nextActive!=="true"&&nextActive!=="false"))throw new Error("Demande de changement de statut invalide.");
 const admin=createSupabaseAdminClient();
 const {data,error}=await admin.from("categories").update({is_active:nextActive==="true"}).eq("id",categoryId).select("id").maybeSingle();
 if(error||!data)throw new Error("Impossible de modifier le statut de cette catégorie.");
 await recordCategoryAction(admin,actor.id,"update",categoryId,{is_active:nextActive==="true"});
 revalidatePath("/admin/categories");
 revalidatePath("/");
}
