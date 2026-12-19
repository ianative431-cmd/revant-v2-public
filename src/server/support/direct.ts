import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin, getCurrentUserRole } from "@/server/auth/roles";
import { notFound } from "next/navigation";

export async function contactForStaff(id: string) {
  const staff = await requireAdmin();
  const role = await getCurrentUserRole();
  if (!["admin", "super_admin"].includes(role) || !/^[a-f0-9-]{36}$/i.test(id)) notFound();
  const db = createSupabaseAdminClient();
  const { data } = await db
    .from("notifications")
    .select("body,data,created_at")
    .eq("id", id)
    .eq("user_id", staff.id)
    .eq("type", "message")
    .maybeSingle();
  const meta = data?.data;
  if (
    !data ||
    !meta ||
    typeof meta !== "object" ||
    Array.isArray(meta) ||
    meta.kind !== "revant_contact" ||
    typeof meta.sender !== "string" ||
    typeof meta.response !== "string" ||
    typeof meta.text !== "string"
  )
    notFound();
  const { data: answer, error } = await db
    .from("notifications")
    .select("id")
    .eq("id", meta.response)
    .eq("user_id", meta.sender)
    .maybeSingle();
  if (error) throw new Error("Vérification de la réponse indisponible.");
  return { sender: meta.sender, response: meta.response, text: meta.text, answered: !!answer };
}
