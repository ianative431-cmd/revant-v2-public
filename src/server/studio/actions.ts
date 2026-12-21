"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { requirePermission } from "@/server/auth/roles";
import { checkRateLimit } from "@/server/security/rate-limit";
import { isId } from "@/server/services/payments/sandbox.mjs";
import { activeShops } from "./access";
import { studioDb } from "./db";

function field(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}
const home = "/compte/boutique/studio",
  team = "/compte/equipes",
  adminPage = "/admin/promotions";
async function updateShop(form: FormData, actor: string, op: string) {
  const id = field(form, "shop"),
    item = field(form, "item");
  if (!isId(id)) return false;
  const db = studioDb();
  if (op === "leave" || op === "decline") {
    const { data } = await db
      .from("studio_members")
      .delete()
      .eq("shop_id", id)
      .eq("user_id", actor)
      .eq("state", op === "leave" ? "accepted" : "invited")
      .select("shop_id");
    return !!data?.length;
  }
  const [shop] = await activeShops([id]);
  if (!shop) return false;
  if (op === "join" && shop.tier === "pro") {
    const { data } = await db
      .from("studio_members")
      .update({ state: "accepted" })
      .eq("shop_id", id)
      .eq("invited_by", shop.owner_id)
      .eq("user_id", actor)
      .eq("state", "invited")
      .select("user_id");
    return !!data?.length;
  }
  if (shop.owner_id !== actor || !isId(item)) return false;
  if (op === "stop") {
    const { data } = await db
      .from("studio_publications")
      .update({ state: "stopped" })
      .eq("shop_id", id)
      .eq("id", item)
      .in("state", ["active", "pending"])
      .select("id");
    return !!data?.length;
  }
  if (op === "story" || op === "boost") {
    const { data } = await db.rpc("studio_publish", {
      p_actor: actor,
      p_shop: id,
      p_product: item,
      p_kind: op,
    });
    return data === true;
  }
  if (op === "remove") {
    const { data } = await db
      .from("studio_members")
      .delete()
      .eq("shop_id", id)
      .eq("user_id", item)
      .select("user_id");
    return !!data?.length;
  }
  if (shop.tier !== "pro") return false;
  if (op === "invite" && item.toLowerCase() !== actor.toLowerCase()) {
    const { data: profile } = await db
      .from("profiles")
      .select("id")
      .eq("id", item)
      .eq("is_suspended", false)
      .maybeSingle();
    if (!profile) return false;
    const { error } = await db
      .from("studio_members")
      .insert({ shop_id: id, user_id: profile.id, invited_by: actor });
    return !error;
  }
  if (op === "cost") {
    const cost = field(form, "cost"),
      threshold = field(form, "threshold");
    if (
      !/^\d{1,10}$/.test(cost) ||
      !/^\d{1,6}$/.test(threshold) ||
      Number(cost) > 1000000000 ||
      Number(threshold) > 100000
    )
      return false;
    const { data: p } = await db
      .from("products")
      .select("id")
      .eq("shop_id", id)
      .eq("currency", "XOF")
      .eq("id", item)
      .maybeSingle();
    if (!p) return false;
    const { error } = await db
      .from("studio_costs")
      .upsert(
        { shop_id: id, product_id: item, cost: Number(cost), threshold: Number(threshold) },
        { onConflict: "shop_id,product_id" },
      );
    return !error;
  }
  return false;
}

export async function studioAction(form: FormData) {
  const user = await requireUserWithLegalConsent();
  const op = field(form, "operation");
  const destination = ["join", "decline", "leave"].includes(op) ? team : home;
  const ok =
    (await checkRateLimit("studio:" + user.id, 30, 300)) &&
    (await updateShop(form, user.id, op).catch(() => false));
  revalidatePath(destination);
  if (ok && ["story", "stop"].includes(op)) revalidatePath("/");
  redirect(destination + "?result=" + (ok ? "ok" : "unavailable"));
}

export async function moderate(form: FormData) {
  const user = await requirePermission("marketing.manage");
  const id = field(form, "post"),
    op = field(form, "operation");
  if (!isId(id) || !["approve", "decline", "stop"].includes(op)) redirect(adminPage + "?result=error");
  const db = studioDb();
  const { data: post } = await db.from("studio_publications").select("*").eq("id", id).maybeSingle();
  if (!post || post.state !== (op === "stop" ? "active" : "pending")) redirect(adminPage + "?result=error");
  if (op === "approve") {
    const [shop] = await activeShops([post.shop_id]);
    const { data: p } = await db
      .from("products")
      .select("id")
      .eq("id", post.product_id)
      .eq("shop_id", post.shop_id)
      .eq("status", "active")
      .gt("stock_quantity", 0)
      .maybeSingle();
    if (!p || post.kind !== "boost" || shop?.tier !== "pro" || shop.owner_id === user.id)
      redirect(adminPage + "?result=error");
  }
  const { data } = await db
    .from("studio_publications")
    .update({
      state: op === "approve" ? "active" : op === "stop" ? "stopped" : "declined",
      reviewed_by: user.id,
      ends_at: op === "approve" ? new Date(Date.now() + 86400000).toISOString() : null,
    })
    .eq("id", id)
    .eq("state", post.state)
    .select("id");
  revalidatePath("/");
  revalidatePath(adminPage);
  redirect(adminPage + "?result=" + (data?.length ? "ok" : "error"));
}
