"use server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { checkRateLimit } from "@/server/security/rate-limit";
import { contactForStaff } from "./direct";

export async function sendContact(id: string | null, _state: string, form: FormData) {
  const user = await requireUserWithLegalConsent();
  const text = String(form.get("body") ?? "").trim();
  if (!text || text.length > 1500) return "Écris un message de 1 à 1 500 caractères.";
  const db = createSupabaseAdminClient();
  if (id) {
    const contact = await contactForStaff(id);
    if (contact.answered) return "Une réponse a déjà été envoyée.";
    if (!(await checkRateLimit("contact:reply:" + user.id, 60, 3600)))
      return "Trop de réponses. Réessaie plus tard.";
    // All copies of one request share the same response UUID. Only one insert can succeed.
    const { error } = await db
      .from("notifications")
      .insert({
        id: contact.response,
        user_id: contact.sender,
        type: "message",
        title: "Réponse de Revant",
        body: text,
        data: {
          kind: "revant_answer",
          category: "support",
          action_label: "Écrire à Revant",
          action_url: "/compte/contact",
        },
      });
    if (error)
      return error.code === "23505" ? "Une réponse a déjà été envoyée." : "Réponse non envoyée. Réessaie.";
    revalidatePath("/admin/contact/" + id);
  } else {
    if (!(await checkRateLimit("contact:create:" + user.id, 5, 3600)))
      return "Trop de demandes. Réessaie plus tard.";
    const { data: staff, error } = await db
      .from("user_roles")
      .select("user_id,role")
      .in("role", ["admin", "super_admin"]);
    if (error || !staff?.length) return "L’assistance est indisponible. Réessaie plus tard.";
    const { data: profiles } = await db
      .from("profiles")
      .select("id")
      .in(
        "id",
        staff.map((s) => s.user_id),
      )
      .eq("is_suspended", false);
    const { data: active } = await (db as unknown as SupabaseClient)
      .from("admin_access_identities")
      .select("user_id")
      .eq("active", true);
    const eligible = new Set([
      ...(active ?? []).map((a) => a.user_id),
      ...staff.filter((s) => s.role === "super_admin").map((s) => s.user_id),
    ]);
    const recipients = (profiles ?? []).filter((p) => eligible.has(p.id) && p.id !== user.id);
    if (!recipients.length) return "Aucun responsable disponible. Réessaie plus tard.";
    const response = randomUUID();
    const { error: failed } = await db.from("notifications").insert(
      recipients.map((p) => {
        const notificationId = randomUUID();
        return {
          id: notificationId,
          user_id: p.id,
          type: "message" as const,
          title: "Contacter Revant",
          body: "Un utilisateur attend une réponse.",
          data: {
            kind: "revant_contact",
            sender: user.id,
            response,
            text,
            category: "support",
            action_label: "Répondre",
            action_url: "/admin/contact/" + notificationId,
          },
        };
      }),
    );
    if (failed) return "Message non envoyé. Réessaie plus tard.";
  }
  revalidatePath("/compte/notifications");
  return "ok";
}
