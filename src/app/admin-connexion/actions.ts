"use server";

import { requireSuperAdmin } from "@/server/auth/roles";
import { checkRateLimit } from "@/server/security/rate-limit";
import { ownerCookie } from "@/server/auth/owner-session";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasAal2, isSuperAdminUser, isTrustedSuperAdminDevice } from "@/server/auth/super-admin";

export type AdminLoginState = { error: string | null };
/** One-time transition through the existing Supabase Auth account. Google OAuth is not offered. */
export async function signInInitialSuperAdmin(_prev:AdminLoginState,_formData:FormData):Promise<AdminLoginState>{void _prev;void _formData;return {error:"La connexion initiale par mot de passe est désactivée. Utilise la vérification par e-mail."};}

export async function beginSuperAdminTotpEnrollment(){return {error:"L’enrôlement TOTP doit passer par la preuve e-mail initiale.",factorId:undefined,qrCode:null,secret:null,alreadyVerified:false};}

export async function verifySuperAdminTotpEnrollment(_prev:AdminLoginState,_formData:FormData):Promise<AdminLoginState>{void _prev;void _formData;return {error:"Ancien parcours désactivé. Recommence la configuration sécurisée."};}

export async function verifySuperAdminMfa(_form:FormData){void _form;return {error:"Accès désactivé."};}

export async function configureSuperAdminIdentity(_prev:AdminLoginState,_formData:FormData):Promise<AdminLoginState>{void _prev;void _formData;return {error:"Ancien parcours désactivé. Recommence la configuration sécurisée."};}

export type DeviceState = { error?: string; message?: string };

export async function changeSuperAdminDevice(_: DeviceState, form: FormData): Promise<DeviceState> {
  const user = await requireSuperAdmin();
  const id = String(form.get("deviceId") ?? "");
  const operation = form.get("operation");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
      (operation !== "approve" && operation !== "revoke") || form.get("confirm") !== "yes") {
    return { error: "Confirme la modification de cet appareil." };
  }
  if (!(await checkRateLimit("owner-devices:" + user.id, 12, 300))) {
    return { error: "Trop de demandes. Réessaie dans quelques minutes." };
  }
  const supabase = await createSupabaseServerClient();
  if (!(await isSuperAdminUser(user.id)) || !(await hasAal2(supabase)) ||
      !(await isTrustedSuperAdminDevice(user.id))) {
    return { error: "Cette action exige une double authentification sur un appareil déjà autorisé." };
  }
  const db = supabase as unknown as SupabaseClient;
  const rpc = operation === "approve" ? "admin_approve_super_admin_device" : "admin_revoke_super_admin_device";
  const { error } = await db.rpc(rpc, { p_device_id: id });
  if (error) return { error: "Modification non confirmée. Actualise la liste des appareils." };
  revalidatePath("/admin/securite/appareils");
  revalidatePath("/admin/securite");
  return { message: operation === "approve" ? "Appareil autorisé." : "Autorisation révoquée." };
}

export async function signOutSuperAdminAction(){
  const supabase=await createSupabaseServerClient();const {data:{user}}=await supabase.auth.getUser();let wasAdmin=false;
  if(user){const db=createSupabaseAdminClient();const {data:roles}=await db.from("user_roles").select("role").eq("user_id",user.id);wasAdmin=Boolean(roles?.some(row=>["super_admin","admin","moderator","finance_admin","support_admin","kyc_admin","catalog_admin","associate"].includes(row.role)));}
  (await cookies()).delete(ownerCookie);
  await supabase.auth.signOut();if(process.env.REVANT_DEPLOYMENT_MODE==="super-admin-private")redirect("/revant-maitre");redirect(wasAdmin?"/admin-connexion":"/connexion");
}
