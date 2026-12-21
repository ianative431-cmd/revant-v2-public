"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { privacyRequest } from "@/server/privacy/requests";
import { isId } from "@/server/services/payments/sandbox.mjs";
import { requireUser } from "@/server/auth/session";
import { checkRateLimit } from "@/server/security/rate-limit";

const path = "/compte/suppression";
export async function requestAccountDeletion(form: FormData) {
  const user = await requireUser();
  if (form.get("confirmation") !== "SUPPRIMER MON COMPTE") redirect(path + "?status=confirmation");
  if (!(await checkRateLimit("privacy-request:" + user.id, 5, 3600))) redirect(path + "?status=limit");
  const result = await privacyRequest("request");
  revalidatePath(path);
  redirect(["requested", "reviewing", "staff"].includes(result.status) ? path : path + "?status=error");
}
export async function cancelAccountDeletion(form: FormData) {
  const id = String(form.get("requestId") ?? "");
  if (!isId(id)) redirect(path + "?status=error");
  const result = await privacyRequest("cancel", id);
  revalidatePath(path);
  redirect(path + (result.status === "cancelled" ? "?status=cancelled" : "?status=error"));
}
