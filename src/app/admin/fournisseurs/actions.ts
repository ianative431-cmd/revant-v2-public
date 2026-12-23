"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireSuperAdmin } from "@/server/auth/roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const path = "/admin/fournisseurs";
function text(form: FormData, key: string, limit: number) {
  const value = form.get(key);
  return typeof value === "string" && value.trim().length <= limit ? value.trim() : "";
}
function parseUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : "";
  } catch { return ""; }
}
function finish(status: string): never {
  revalidatePath(path);
  revalidatePath("/compte/boutique/fournisseurs");
  redirect(`${path}?result=${status}`);
}

export async function createSupplier(formData: FormData) {
  const owner = await requireSuperAdmin();
  const name = text(formData, "name", 120);
  const category = text(formData, "category", 80);
  const description = text(formData, "description", 500);
  const url = parseUrl(text(formData, "url", 2048));
  const whatsapp = text(formData, "whatsapp", 16);
  const audit = text(formData, "audit", 500);
  const delivery = text(formData, "delivery", 500);
  if ([name, category, description, audit, delivery].some(value => value.length < 2) ||
    !url || (whatsapp && !/^\+[1-9][0-9]{6,14}$/.test(whatsapp))) finish("invalid");
  const db = createSupabaseAdminClient();
  const { error } = await db.from("supplier_directory").insert({
    name, category, description, url, whatsapp: whatsapp || null, audit, delivery,
    status: "pending", created_by: owner.id,
  });
  finish(error ? "error" : "pending");
}

export async function reviewSupplier(formData: FormData) {
  const owner = await requireSuperAdmin();
  const id = text(formData, "id", 64);
  const currentStatus = formData.get("currentStatus");
  const status = formData.get("status");
  if (!/^[0-9a-f-]{36}$/i.test(id) ||
    (currentStatus !== "pending" && currentStatus !== "approved") ||
    (status !== "approved" && status !== "rejected") ||
    (status === "approved" && (currentStatus !== "pending" || formData.get("reviewed") !== "yes"))) finish("invalid");
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("supplier_directory").update({
    status, reviewed_by: owner.id, reviewed_at: new Date().toISOString(),
  }).eq("id", id).eq("status", currentStatus).select("id").maybeSingle();
  finish(error || !data ? "error" : status);
}
