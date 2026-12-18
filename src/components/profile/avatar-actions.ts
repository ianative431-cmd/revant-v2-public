"use server";
import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AVATAR_BUCKET, buildAvatarPath, extractAvatarPathFromPublicUrl } from "@/lib/avatar";

export async function saveAvatar(input: FormData) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return { error: "error-session" } as const;
  const remove = input.get("intent") === "delete";
  const bucket = supabase.storage.from(AVATAR_BUCKET);
  let url: string | null = null;
  const path = buildAvatarPath(user.id);
  if (!remove) {
    const file = input.get("photo");
    if (!(file instanceof File) || file.type !== "image/jpeg" || file.size > 2 * 1024 * 1024)
      return { error: "error-type" } as const;
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) return { error: "error-type" } as const;
    const result = await bucket.upload(path, bytes, { contentType: "image/jpeg", upsert: false });
    if (result.error) return { error: "error-storage" } as const;
    url = bucket.getPublicUrl(path).data.publicUrl;
  }
  const previous = user.user_metadata?.avatar_url;
  const update = await supabase.auth.updateUser({ data: { avatar_url: url } });
  if (update.error || !update.data.user || (update.data.user.user_metadata?.avatar_url ?? null) !== url) {
    if (!remove && update.error?.status && update.error.status < 500)
      await bucket.remove([path]).catch(() => {});
    return { error: "error-profile" } as const;
  }
  if (typeof previous === "string" && previous !== url) {
    try {
      const old = extractAvatarPathFromPublicUrl(previous);
      if (old?.startsWith(user.id + "/") && /^\d+\.jpg$/.test(old.slice(user.id.length + 1)))
        await bucket.remove([old]);
    } catch {
      /* A cleanup failure must not cancel a saved avatar. */
    }
  }
  revalidatePath("/compte");
  revalidatePath("/");
  return { url } as const;
}
