"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/server/auth/roles";

export type CategoryImageActionState = { error: string | null; success: string | null };

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const BUCKET = "product-images";
const PUBLIC_PREFIX = "/storage/v1/object/public/product-images/category-covers/";

function previousCategoryPath(url: string | null): string | null {
  if (!url) return null;
  const index = url.indexOf(PUBLIC_PREFIX);
  if (index < 0) return null;
  const rawPath = url.slice(index + PUBLIC_PREFIX.length).split(/[?#]/, 1)[0];
  try { return decodeURIComponent(rawPath); } catch { return null; }
}

function matchesImageSignature(type: string, bytes: Uint8Array): boolean {
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (type === "image/webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}

export async function uploadCategoryImage(_previous: CategoryImageActionState, formData: FormData): Promise<CategoryImageActionState> {
  const adminUser = await requireSuperAdmin();
  const categoryId = String(formData.get("categoryId") ?? "");
  const file = formData.get("image");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(categoryId)) return { error: "Catégorie invalide.", success: null };
  if (!(file instanceof File) || file.size === 0) return { error: "Choisis une image avant de continuer.", success: null };
  if (!ALLOWED_TYPES.has(file.type)) return { error: "Format refusé. Utilise JPG, PNG ou WebP.", success: null };
  if (file.size > MAX_IMAGE_BYTES) return { error: "L’image dépasse 5 Mo. Réduis sa taille puis réessaie.", success: null };

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesImageSignature(file.type, bytes)) return { error: "Le fichier ne correspond pas à son format déclaré. Choisis une véritable image JPG, PNG ou WebP.", success: null };

  const admin = createSupabaseAdminClient();
  const { data: category, error: categoryError } = await admin.from("categories").select("id,image_url,name").eq("id", categoryId).maybeSingle();
  if (categoryError || !category) return { error: "Cette catégorie est introuvable.", success: null };

  const path = `category-covers/${categoryId}/${randomUUID()}.${EXTENSIONS[file.type]}`;
  const { error: uploadError } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (uploadError) return { error: "L’envoi de l’image a échoué. Réessaie dans un instant.", success: null };

  const { data: publicData } = admin.storage.from(BUCKET).getPublicUrl(path);
  const { error: updateError } = await admin.from("categories").update({ image_url: publicData.publicUrl }).eq("id", categoryId);
  if (updateError) {
    await admin.storage.from(BUCKET).remove([path]);
    return { error: "L’image est envoyée, mais son association à la catégorie a échoué.", success: null };
  }

  const { error: auditError } = await admin.from("admin_actions").insert({
    admin_id: adminUser.id,
    action: "category_image_upload",
    target_type: "category",
    target_id: categoryId,
    metadata: { category_name: category.name, storage_path: path, mime_type: file.type, size_bytes: file.size },
  });
  if (auditError) {
    await admin.from("categories").update({ image_url: category.image_url }).eq("id", categoryId);
    await admin.storage.from(BUCKET).remove([path]);
    return { error: "L’image n’a pas été enregistrée : le journal de sécurité n’a pas confirmé l’opération.", success: null };
  }

  const oldPath = previousCategoryPath(category.image_url);
  if (oldPath && oldPath !== path) await admin.storage.from(BUCKET).remove([`category-covers/${oldPath}`]);

  revalidatePath("/");
  revalidatePath("/categories");
  revalidatePath("/admin/categories");
  return { error: null, success: `Image mise à jour pour « ${category.name} ».` };
}

export async function removeCategoryImage(_previous: CategoryImageActionState, formData: FormData): Promise<CategoryImageActionState> {
  const adminUser = await requireSuperAdmin();
  const categoryId = String(formData.get("categoryId") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(categoryId)) return { error: "Catégorie invalide.", success: null };

  const admin = createSupabaseAdminClient();
  const { data: category, error } = await admin.from("categories").select("id,image_url,name").eq("id", categoryId).maybeSingle();
  if (error || !category) return { error: "Cette catégorie est introuvable.", success: null };
  if (!category.image_url) return { error: null, success: "Cette catégorie n’a déjà aucune image." };

  const { error: updateError } = await admin.from("categories").update({ image_url: null }).eq("id", categoryId);
  if (updateError) return { error: "Impossible de retirer l’image de la catégorie.", success: null };

  const { error: auditError } = await admin.from("admin_actions").insert({
    admin_id: adminUser.id,
    action: "category_image_remove",
    target_type: "category",
    target_id: categoryId,
    metadata: { category_name: category.name },
  });
  if (auditError) {
    await admin.from("categories").update({ image_url: category.image_url }).eq("id", categoryId);
    return { error: "L’image n’a pas été retirée : le journal de sécurité n’a pas confirmé l’opération.", success: null };
  }

  const oldPath = previousCategoryPath(category.image_url);
  if (oldPath) await admin.storage.from(BUCKET).remove([`category-covers/${oldPath}`]);

  revalidatePath("/");
  revalidatePath("/categories");
  revalidatePath("/admin/categories");
  return { error: null, success: `Image retirée de « ${category.name} ».` };
}
