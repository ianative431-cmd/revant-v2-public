"use server";

import {manualIdentity,adminDigest} from "@/server/auth/manual-admin.mjs";
import { ownerCookie } from "@/server/auth/owner-session";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkRateLimit, getClientIdentifier, RATE_LIMIT_ERROR_MESSAGE } from "@/server/security/rate-limit";
import { digestSuperAdminAccessKey, hasAal2, isSuperAdminUser, isTrustedSuperAdminDevice, normalizeAdminName, safeDigestEqual } from "@/server/auth/super-admin";
import { getSessionIdFromAccessToken } from "@/server/auth/admin-access";
import { isAccessScopeAllowed, resolveDeploymentMode } from "@/server/deployment-surface.mjs";

export type AdminLoginState = { error: string | null };
const genericLoginError = "Identifiants incorrects ou accès non autorisé.";
const validName = (v:string) => v.trim().length >= 2 && v.trim().length <= 60;

async function getCurrentSuperAdmin(){const supabase=await createSupabaseServerClient();const {data:{user},error}=await supabase.auth.getUser();if(error||!user||!(await isSuperAdminUser(user.id)))return null;return {supabase,user};}

export async function signInTeamAdmin(_prev:AdminLoginState,formData:FormData):Promise<AdminLoginState>{
  const manual=manualIdentity(formData)
  const username=String(formData.get("username")??"").trim(),key=String(formData.get("accessKey")??"");
  const accessScope=String(formData.get("accessScope")??"");
  const deploymentMode=resolveDeploymentMode(process.env.REVANT_DEPLOYMENT_MODE,process.env.NODE_ENV);
  if(accessScope!=="admin"||!isAccessScopeAllowed(deploymentMode,accessScope)||(!manual&&(!validName(username)||username.toLowerCase().startsWith("adm:")||!/^[a-f0-9]{64}$/i.test(key))))return {error:genericLoginError};
  const normalizedUsername=manual?.login??normalizeAdminName(username),ip=await getClientIdentifier();
  const checks=[checkRateLimit("admin-access-login:"+normalizedUsername,5,900)];
  if(ip!=="unknown")checks.push(checkRateLimit("admin-access-login:ip:"+ip,10,900));
  if((await Promise.all(checks)).some(x=>!x))return {error:RATE_LIMIT_ERROR_MESSAGE};

  const db=createSupabaseAdminClient();
  type AccessRow={id:string;user_id:string;workspace_roles?:string[];access_key_salt:string;access_key_digest:string};
  type AccessQuery={eq:(column:string,value:unknown)=>AccessQuery;limit:(count:number)=>PromiseLike<{data:AccessRow[]|null;error:{message:string}|null}>};
  type AccessDb={from:(table:string)=>{select:(columns:string)=>AccessQuery;insert:(values:Record<string,unknown>)=>PromiseLike<{error:{message:string}|null}>}};
  const accessDb=db as unknown as AccessDb;
  const {data:memberIdentities,error:memberIdentityError}=await accessDb.from("admin_access_identities").select("id,user_id,workspace_roles,access_key_salt,access_key_digest").eq("username_normalized",normalizedUsername).eq("active",true).limit(2);
  if(memberIdentityError||!memberIdentities?.length)return {error:genericLoginError};
  const memberIdentity=memberIdentities[0];
  const digest=manual?await adminDigest(key,memberIdentity.access_key_salt):digestSuperAdminAccessKey(key,memberIdentity.access_key_salt)
  if(!safeDigestEqual(digest,memberIdentity.access_key_digest))return {error:genericLoginError};
  const isMember=Boolean(manual&&memberIdentity.workspace_roles?.includes("member"));
  if(!isMember){
    const {data:associateRole,error:roleError}=await db.from("user_roles").select("user_id").eq("user_id",memberIdentity.user_id).eq("role",manual?"admin":"associate").maybeSingle();
    if(roleError||!associateRole)return {error:genericLoginError};
  }
  if(await isSuperAdminUser(memberIdentity.user_id))return {error:genericLoginError};
  const {data:profile,error:profileError}=await db.from("profiles").select("is_suspended").eq("id",memberIdentity.user_id).maybeSingle();
  if(profileError||!profile||profile.is_suspended)return {error:genericLoginError};
  const {data:authResult,error:authError}=await db.auth.admin.getUserById(memberIdentity.user_id),email=authResult.user?.email;
  if(authError||!email||(manual&&(!authResult.user?.app_metadata[isMember?"revant_manual_member":"revant_manual_admin"]||!email.endsWith("@admin.revant.invalid")))||!authResult.user?.email_confirmed_at)return {error:genericLoginError};

  // Generate a Supabase magic-link token server-side and verify it immediately. No email is sent and no password is changed.
  const {data:generated,error:generateError}=await db.auth.admin.generateLink({type:"magiclink",email});
  const tokenHash=(generated as unknown as {properties?:{hashed_token?:string}}|null)?.properties?.hashed_token;
  if(generateError||!tokenHash)return {error:genericLoginError};
  const supabase=await createSupabaseServerClient();const {data:verified,error:verifyError}=await supabase.auth.verifyOtp({token_hash:tokenHash,type:"magiclink"});
  const session=verified.session;if(verifyError||!session||session.user.id!==memberIdentity.user_id){await supabase.auth.signOut();return {error:genericLoginError};}
  const sessionId=getSessionIdFromAccessToken(session.access_token);if(!sessionId){await supabase.auth.signOut();return {error:genericLoginError};}
  const bind=db.rpc.bind(db) as unknown as (name:string,params:Record<string,string>)=>Promise<{error:unknown}>
  const {error:sessionInsertError}=manual?await bind(isMember?"bind_workspace_member":"bind_manual_administrator",{p_target:memberIdentity.user_id,p_session:sessionId,p_salt:memberIdentity.access_key_salt}):await accessDb.from("admin_access_sessions").insert({identity_id:memberIdentity.id,user_id:memberIdentity.user_id,session_id:sessionId,expires_at:new Date(Date.now()+7*24*60*60*1000).toISOString()});
  if(sessionInsertError){await supabase.auth.signOut();return {error:genericLoginError};}
  redirect("/admin");
}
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
