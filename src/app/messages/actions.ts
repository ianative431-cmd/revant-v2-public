"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveChat } from "@/server/messages/direct";
import { checkRateLimit } from "@/server/security/rate-limit";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function sendTextMessage(formData: FormData) {
  const user = await requireUserWithLegalConsent();
  const conversationId = typeof formData.get("conversationId") === "string" ? String(formData.get("conversationId")) : "";
  const body = typeof formData.get("body") === "string" ? String(formData.get("body")).trim() : "";
  if (!UUID_PATTERN.test(conversationId) || !body || body.length > 2000) {
    redirect("/messages?status=invalid");
  }

  const supabase = await createSupabaseServerClient();
  const db = supabase as unknown as SupabaseClient;
  const contact = await resolveChat(db,user.id,{conversation:conversationId}).catch(() => null);
  if (!contact?.thread) redirect("/messages?status=unavailable");
  if (!(await checkRateLimit("message:" + user.id, 40, 60))) redirect(`/messages/${conversationId}?status=error`);

  const { error } = await db.from("messages").insert({
    conversation_id: conversationId,
    sender_id: user.id,
    type: "text",
    body,
  });
  if (error) redirect(`/messages/${conversationId}?status=error`);
  revalidatePath("/messages");
  revalidatePath(`/messages/${conversationId}`);
  redirect(`/messages/${conversationId}`);
}

export async function startConversationAboutProduct(formData: FormData) {
  const user = await requireUserWithLegalConsent();
  const productId = typeof formData.get("productId") === "string" ? String(formData.get("productId")) : "";
  if (!UUID_PATTERN.test(productId)) redirect("/messages?status=invalid");

  const supabase = await createSupabaseServerClient();
  const db = supabase as unknown as SupabaseClient;
  const { data: product } = await db
    .from("products")
    .select("id,shop_id,status")
    .eq("id", productId)
    .eq("status", "active")
    .maybeSingle();
  if (!product?.shop_id) redirect("/messages?status=unavailable");

  return openShopChat(db,user.id,product.shop_id);
}

async function openShopChat(db: SupabaseClient, user: string, shop: string) {
  if (!UUID_PATTERN.test(shop)) redirect("/messages?status=invalid");
  if (!(await checkRateLimit("conversation:" + user, 30, 60))) redirect("/messages?status=unavailable");
  const chat = await resolveChat(db,user,{shop},true).catch(() => null);
  if (!chat?.thread) redirect("/messages?status=unavailable");
  revalidatePath("/messages");
  redirect(`/messages/${chat.thread.id}`);
}

export async function startConversationWithShop(formData: FormData) {
  const user = await requireUserWithLegalConsent();
  const db = await createSupabaseServerClient();
  return openShopChat(db as unknown as SupabaseClient,user.id,String(formData.get("shopId") ?? ""));
}
