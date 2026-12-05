"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkRateLimit, getClientIdentifier, RATE_LIMIT_ERROR_MESSAGE } from "@/server/security/rate-limit";
import { createDeviceToken, digestDeviceToken, digestSuperAdminAccessKey, hasAal2, isSuperAdminUser, isTrustedSuperAdminDevice, normalizeAdminName, safeDigestEqual } from "@/server/auth/super-admin";
import { getSessionIdFromAccessToken } from "@/server/auth/admin-access";
import { isAccessScopeAllowed, resolveDeploymentMode } from "@/server/deployment-surface.mjs";

export type AdminLoginState = { error: string | null };
const genericLoginError = "Identifiants incorrects ou accès non autorisé.";
const DEVICE_COOKIE = process.env.NODE_ENV === "production" ? "__Host-revant-super-admin-device" : "revant-super-admin-device";
const DEVICE_COOKIE_OPTIONS = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge: 60 * 60 * 24 * 365 };
const validName = (v:string) => v.trim().length >= 2 && v.trim().length <= 60;

async function getCurrentSuperAdmin(){const supabase=await createSupabaseServerClient();const {data:{user},error}=await supabase.auth.getUser();if(error||!user||!(await isSuperAdminUser(user.id)))return null;return {supabase,user};}

async function registerOrCheckDevice(userId:string,deviceName:string){
  const db=createSupabaseAdminClient();const store=await cookies();const token=store.get(DEVICE_COOKIE)?.value;
  if(token){const {data:existing}=await db.from("super_admin_devices").select("id,status").eq("user_id",userId).eq("device_token_digest",digestDeviceToken(token)).maybeSingle();if(existing?.status==="approved"){await db.from("super_admin_devices").update({last_seen_at:new Date().toISOString()}).eq("id",existing.id);redirect("/admin");}if(existing?.status==="pending")redirect("/super-admin-connexion/appareil-en-attente");store.delete(DEVICE_COOKIE);}
  // A fresh device must never approve itself, even if every previously trusted device was revoked.
  // The one-time bootstrap path explicitly registers the first trusted device in configureSuperAdminIdentity.
  const fresh=createDeviceToken();const status="pending";
  const {error}=await db.from("super_admin_devices").insert({user_id:userId,device_name:deviceName,device_token_digest:digestDeviceToken(fresh),status,approved_at:null,last_seen_at:new Date().toISOString()});
  if(error)return {error:"Impossible d'enregistrer cet appareil."};store.set(DEVICE_COOKIE,fresh,DEVICE_COOKIE_OPTIONS);if(status==="pending")redirect("/super-admin-connexion/appareil-en-attente");redirect("/admin");
}

export async function signInSuperAdmin(_prev:AdminLoginState,formData:FormData):Promise<AdminLoginState>{
  const username=String(formData.get("username")??"").trim(),key=String(formData.get("accessKey")??"");
  const accessScope=String(formData.get("accessScope")??"");
  const deploymentMode=resolveDeploymentMode(process.env.REVANT_DEPLOYMENT_MODE,process.env.NODE_ENV);
  if(!isAccessScopeAllowed(deploymentMode,accessScope)||!validName(username)||!/^[a-f0-9]{64}$/i.test(key))return {error:genericLoginError};
  const normalizedUsername=normalizeAdminName(username),ip=await getClientIdentifier();
  const checks=[checkRateLimit("admin-access-login:"+normalizedUsername,5,900)];
  if(ip!=="unknown")checks.push(checkRateLimit("admin-access-login:ip:"+ip,10,900));
  if((await Promise.all(checks)).some(x=>!x))return {error:RATE_LIMIT_ERROR_MESSAGE};

  const db=createSupabaseAdminClient();
  type AccessRow={id:string;user_id:string;access_key_salt:string;access_key_digest:string};
  type AccessQuery={eq:(column:string,value:unknown)=>AccessQuery;limit:(count:number)=>PromiseLike<{data:AccessRow[]|null;error:{message:string}|null}>};
  type AccessDb={from:(table:string)=>{select:(columns:string)=>AccessQuery;insert:(values:Record<string,unknown>)=>PromiseLike<{error:{message:string}|null}>}};
  const accessDb=db as unknown as AccessDb;
  const {data:superIdentities,error:superIdentityError}=accessScope==="super_admin"
    ? await db.from("super_admin_identities").select("user_id,access_key_salt,access_key_digest").eq("first_name_normalized",normalizedUsername).eq("last_name_normalized",normalizeAdminName("Super Admin")).limit(2)
    : {data:[],error:null};
  if(superIdentityError)return {error:genericLoginError};
  if(superIdentities?.length){
    const identity=superIdentities[0];
    if(!safeDigestEqual(digestSuperAdminAccessKey(key,identity.access_key_salt),identity.access_key_digest)||!(await isSuperAdminUser(identity.user_id)))return {error:genericLoginError};
    const {data:authResult,error:authError}=await db.auth.admin.getUserById(identity.user_id),email=authResult.user?.email;
    if(authError||!email)return {error:genericLoginError};
    const supabase=await createSupabaseServerClient();const {error}=await supabase.auth.signInWithPassword({email,password:key});if(error)return {error:genericLoginError};
    const {data:{user}}=await supabase.auth.getUser();if(!user||user.id!==identity.user_id||!(await isSuperAdminUser(user.id))){await supabase.auth.signOut();return {error:genericLoginError};}
    redirect("/admin");
  }

  if(accessScope==="super_admin")return {error:genericLoginError};
  const {data:memberIdentities,error:memberIdentityError}=await accessDb.from("admin_access_identities").select("id,user_id,access_key_salt,access_key_digest").eq("username_normalized",normalizedUsername).eq("active",true).limit(2);
  if(memberIdentityError||!memberIdentities?.length)return {error:genericLoginError};
  const memberIdentity=memberIdentities[0];
  if(!safeDigestEqual(digestSuperAdminAccessKey(key,memberIdentity.access_key_salt),memberIdentity.access_key_digest))return {error:genericLoginError};
  const {data:associateRole,error:roleError}=await db.from("user_roles").select("user_id").eq("user_id",memberIdentity.user_id).eq("role","associate").maybeSingle();
  if(roleError||!associateRole)return {error:genericLoginError};
  const {data:profile,error:profileError}=await db.from("profiles").select("is_suspended").eq("id",memberIdentity.user_id).maybeSingle();
  if(profileError||profile?.is_suspended)return {error:genericLoginError};
  const {data:authResult,error:authError}=await db.auth.admin.getUserById(memberIdentity.user_id),email=authResult.user?.email;
  if(authError||!email||!authResult.user?.email_confirmed_at)return {error:genericLoginError};

  // Generate a Supabase magic-link token server-side and verify it immediately. No email is sent and no password is changed.
  const {data:generated,error:generateError}=await db.auth.admin.generateLink({type:"magiclink",email});
  const tokenHash=(generated as unknown as {properties?:{hashed_token?:string}}|null)?.properties?.hashed_token;
  if(generateError||!tokenHash)return {error:genericLoginError};
  const supabase=await createSupabaseServerClient();const {data:verified,error:verifyError}=await supabase.auth.verifyOtp({email,token_hash:tokenHash,type:"magiclink"});
  const session=verified.session;if(verifyError||!session||session.user.id!==memberIdentity.user_id){await supabase.auth.signOut();return {error:genericLoginError};}
  const sessionId=getSessionIdFromAccessToken(session.access_token);if(!sessionId){await supabase.auth.signOut();return {error:genericLoginError};}
  const {error:sessionInsertError}=await accessDb.from("admin_access_sessions").insert({identity_id:memberIdentity.id,user_id:memberIdentity.user_id,session_id:sessionId,expires_at:new Date(Date.now()+7*24*60*60*1000).toISOString()});
  if(sessionInsertError){await supabase.auth.signOut();return {error:genericLoginError};}
  redirect("/admin");
}
/** One-time transition through the existing Supabase Auth account. Google OAuth is not offered. */
export async function signInInitialSuperAdmin(_prev:AdminLoginState,_formData:FormData):Promise<AdminLoginState>{void _prev;void _formData;return {error:"La connexion initiale par mot de passe est désactivée. Utilise la vérification par e-mail."};}

export async function beginSuperAdminTotpEnrollment(){return {error:"L’enrôlement TOTP doit passer par la preuve e-mail initiale.",factorId:undefined,qrCode:null,secret:null,alreadyVerified:false};}

export async function verifySuperAdminTotpEnrollment(_prev:AdminLoginState,_formData:FormData):Promise<AdminLoginState>{void _prev;void _formData;return {error:"Ancien parcours désactivé. Recommence la configuration sécurisée."};}

export async function verifySuperAdminMfa(formData:FormData){
  const code=String(formData.get("code")??"").trim(),deviceName=String(formData.get("deviceName")??"").trim(),next=String(formData.get("next")??"admin");if(!/^\d{6,8}$/.test(code)||deviceName.length<2||deviceName.length>80)return {error:"Code ou nom d'appareil invalide."};const current=await getCurrentSuperAdmin();if(!current)return {error:"Session expirée. Recommence la connexion."};
  const ip=await getClientIdentifier();const checks=[checkRateLimit(`super-admin-mfa:${current.user.id}`,5,900)];if(ip!=="unknown")checks.push(checkRateLimit(`super-admin-mfa:ip:${ip}`,10,900));if((await Promise.all(checks)).some(x=>!x))return {error:RATE_LIMIT_ERROR_MESSAGE};
  const {data:factors,error:factorsError}=await current.supabase.auth.mfa.listFactors();if(factorsError||!factors)return {error:"Impossible de vérifier les facteurs de sécurité."};const factor=factors.totp.find(f=>f.status==="verified");if(!factor)redirect("/super-admin-connexion/securite");
  const {data:challenge,error:challengeError}=await current.supabase.auth.mfa.challenge({factorId:factor.id});if(challengeError||!challenge)return {error:"Impossible de vérifier le code."};const {error}=await current.supabase.auth.mfa.verify({factorId:factor.id,challengeId:challenge.id,code});if(error||!(await hasAal2(current.supabase)))return {error:"Code incorrect ou authentification renforcée non confirmée."};if(next==="setup")redirect("/super-admin-connexion/configurer");return registerOrCheckDevice(current.user.id,deviceName);
}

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
  await supabase.auth.signOut();redirect(wasAdmin?"/admin-connexion":"/connexion");
}
