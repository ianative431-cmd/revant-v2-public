"use server";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { requireSuperAdmin } from "@/server/auth/roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { bannerKey, banners } from "@/lib/home-banner";
export async function publishBanner(data: FormData) {
  const user = await requireSuperAdmin();
  const admin = createSupabaseAdminClient();
  const choice = data.get("choice");
  let value = banners.find((b) => b.id === choice)?.id;
  let upload = "";
  if (choice === "photo") {
    const file = data.get("photo");
    if (!(file instanceof File) || file.type !== "image/jpeg" || file.size > 850000)
      return { error: "Photo trop lourde ou invalide." };
    let bytes: Buffer;
    try {
      const photo = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 4000000 });
      if ((await photo.metadata()).format !== "jpeg") throw Error();
      bytes = await photo.rotate().resize(1440, 800).webp({ quality: 86 }).toBuffer();
    } catch {
      return { error: "Photo illisible." };
    }
    upload = "revant-banners/" + crypto.randomUUID() + ".webp";
    const result = await admin.storage
      .from("shop-media")
      .upload(upload, bytes, { contentType: "image/webp" });
    if (result.error) return { error: "Envoi de la photo impossible." };
    value = upload;
  }
  if (!value) return { error: "Choix invalide." };
  const { error } = await admin
    .from("system_settings")
    .upsert(
      {
        key: bannerKey,
        value,
        value_type: "string",
        description: "Bannière de l’accueil Revant",
        is_public: true,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" },
    );
  if (error) {
    if (upload) await admin.storage.from("shop-media").remove([upload]);
    return { error: "Enregistrement impossible. Réessaie." };
  }
  revalidatePath("/admin/parametres");
  return { value };
}
