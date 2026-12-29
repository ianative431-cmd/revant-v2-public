"use server";

import { ownerCookie } from "@/server/auth/owner-session";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasAal2, isSuperAdminUser, isTrustedSuperAdminDevice } from "@/server/auth/super-admin";

export type AdminLoginState = { error: string | null };
async function getCurrentSuperAdmin(){const supabase=await createSupabaseServerClient();const {data:{user},error}=await supabase.auth.getUser();if(error||!user||!(await isSuperAdminUser(user.id)))return null;return {supabase,user};}

/** One-time transition through the existing Supabase Auth account. Google OAuth is not offered. */
export async function signInInitialSuperAdmin(_prev:AdminLoginState,_formData:FormData):Promise<AdminLoginState>{void _prev;void _formData;return {error:"La connexion initiale par mot de passe est désactivée. Utilise la vérification par e-mail."};}

export async function beginSuperAdminTotpEnrollment(){return {error:"L’enrôlement TOTP doit passer par la preuve e-mail initiale.",factorId:undefined,qrCode:null,secret:null,alreadyVerified:false};}

export async function verifySuperAdminTotpEnrollment(_prev:AdminLoginState,_formData:FormData):Promise<AdminLoginState>{void _prev;void _formData;return {error:"Ancien parcours désactivé. Recommence la configuration sécurisée."};}

export async function verifySuperAdminMfa(_form:FormData){void _form;return {error:"Accès désactivé."};}

export async function configureSuperAdminIdentity(_prev:AdminLoginState,_formData:FormData):Promise<AdminLoginState>{void _prev;void _formData;return {error:"Ancien parcours désactivé. Recommence la configuration sécurisée."};}

export async function approveSuperAdminDevice(formData: FormData) {
  const id = String(formData.get("deviceId") ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return;

  const current = await getCurrentSuperAdmin();
  if (!current || !(await hasAal2(current.supabase)) || !(await isTrustedSuperAdminDevice(current.user.id))) return;

  const db = current.supabase as unknown as SupabaseClient;
  const { error } = await db.rpc("admin_approve_super_admin_device", { p_device_id: id });
  if (error) throw new Error("Impossible d’approuver cet appareil.");

  revalidatePath("/admin/securite/appareils");
}
export async function revokeSuperAdminDevice(formData: FormData) {
  const id = String(formData.get("deviceId") ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return;

  const current = await getCurrentSuperAdmin();
  if (!current || !(await hasAal2(current.supabase)) || !(await isTrustedSuperAdminDevice(current.user.id))) return;

  const db = current.supabase as unknown as SupabaseClient;
  const { error } = await db.rpc("admin_revoke_super_admin_device", { p_device_id: id });
  if (error) throw new Error("Impossible de révoquer cet appareil.");

  revalidatePath("/admin/securite/appareils");
}
export async function signOutSuperAdminAction(){
  const supabase=await createSupabaseServerClient();const {data:{user}}=await supabase.auth.getUser();let wasAdmin=false;
  if(user){const db=createSupabaseAdminClient();const {data:roles}=await db.from("user_roles").select("role").eq("user_id",user.id);wasAdmin=Boolean(roles?.some(row=>["super_admin","admin","moderator","finance_admin","support_admin","kyc_admin","catalog_admin","associate"].includes(row.role)));}
  (await cookies()).delete(ownerCookie);
  await supabase.auth.signOut();if(process.env.REVANT_DEPLOYMENT_MODE==="super-admin-private")redirect("/revant-maitre");redirect(wasAdmin?"/admin-connexion":"/connexion");
}
