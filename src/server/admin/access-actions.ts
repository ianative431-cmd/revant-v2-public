"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth/roles";
import { createAccessKeySalt,digestSuperAdminAccessKey,hasAal2,isTrustedSuperAdminDevice,normalizeAdminName } from "@/server/auth/super-admin";
import { checkRateLimit,getClientIdentifier,RATE_LIMIT_ERROR_MESSAGE } from "@/server/security/rate-limit";
export type AdminAccessKeyState={error:string|null;accessKey:string|null;username:string|null;userId:string|null};
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validName=(value:string)=>value.trim().length>=2&&value.trim().length<=60;
type RpcClient={rpc:(name:string,args:Record<string,unknown>)=>Promise<{data:unknown;error:{message:string}|null}>};
type AccessRow={is_suspended?:boolean};
type AuthAdminClient={auth:{admin:{getUserById:(id:string)=>Promise<{data:{user:{email?:string|null;email_confirmed_at?:string|null}|null};error:{message:string}|null}>}};from:(table:string)=>{select:(columns:string)=>{eq:(column:string,value:string)=>{maybeSingle:()=>Promise<{data:AccessRow|null;error:{message:string}|null}>}}}};
async function requireSecureSuperAdmin(){const actor=await requireSuperAdmin();const supabase=await createSupabaseServerClient();if(!(await hasAal2(supabase))||!(await isTrustedSuperAdminDevice(actor.id)))return {actor:null,error:"Confirme d’abord ton authentification renforcée depuis un appareil approuvé."};return {actor,error:null};}
export async function issueAdminAccessKeyAction(_previous:AdminAccessKeyState,formData:FormData):Promise<AdminAccessKeyState>{
 const secure=await requireSecureSuperAdmin();if(!secure.actor)return {error:secure.error,accessKey:null,username:null,userId:null};
 const userId=String(formData.get("userId")??"").trim(),username=String(formData.get("username")??"").trim(),usernameNormalized=normalizeAdminName(username);
 if(!UUID_RE.test(userId)||!validName(username)||usernameNormalized.length<2)return {error:"Sélectionne un compte valide et un nom d’accès de 2 à 60 caractères.",accessKey:null,username:null,userId:null};
 const ip=await getClientIdentifier(),checks=[checkRateLimit(`admin-access-issue:${secure.actor.id}`,8,900)];if(ip!=="unknown")checks.push(checkRateLimit(`admin-access-issue:ip:${ip}`,12,900));if((await Promise.all(checks)).some(allowed=>!allowed))return {error:RATE_LIMIT_ERROR_MESSAGE,accessKey:null,username:null,userId:null};
 const admin=createSupabaseAdminClient() as unknown as AuthAdminClient;const {data:authResult,error:authError}=await admin.auth.admin.getUserById(userId);const email=authResult.user?.email;
 if(authError||!authResult.user||!email||!authResult.user.email_confirmed_at)return {error:"Le compte choisi doit déjà posséder une adresse e-mail vérifiée dans Revant.",accessKey:null,username:null,userId:null};
 const {data:profile,error:profileError}=await admin.from("profiles").select("is_suspended").eq("id",userId).maybeSingle();if(profileError||profile?.is_suspended)return {error:"Ce compte est suspendu ou ne peut pas recevoir un accès administrateur.",accessKey:null,username:null,userId:null};
 const accessKey=randomBytes(32).toString("hex"),salt=createAccessKeySalt(),digest=digestSuperAdminAccessKey(accessKey,salt);const supabase=await createSupabaseServerClient();const rpc=supabase.rpc.bind(supabase) as unknown as RpcClient["rpc"];
 const {error}=await rpc("admin_issue_member_access",{p_user_id:userId,p_username:username,p_username_normalized:usernameNormalized,p_access_key_salt:salt,p_access_key_digest:digest});
 if(error){const message=error.message;const friendly=message.includes("username_taken")?"Ce nom d’accès est déjà utilisé.":message.includes("username_reserved")?"Ce nom est réservé au Super Admin.":message.includes("super_admin_protected")?"Un compte Super Admin ne peut pas devenir un Admin associé.":"Impossible de générer cet accès. Vérifie le compte et réessaie.";return {error:friendly,accessKey:null,username:null,userId:null};}
 revalidatePath("/admin/equipe");revalidatePath("/admin");return {error:null,accessKey,username,userId};
}
export async function revokeAdminAccessKeyAction(formData:FormData):Promise<void>{const secure=await requireSecureSuperAdmin();if(!secure.actor)throw new Error(secure.error??"Accès refusé.");const userId=String(formData.get("userId")??"").trim();if(!UUID_RE.test(userId))throw new Error("Compte administrateur invalide.");const supabase=await createSupabaseServerClient();const rpc=supabase.rpc.bind(supabase) as unknown as RpcClient["rpc"];const {error}=await rpc("admin_revoke_member_access",{p_user_id:userId});if(error)throw new Error("Impossible de révoquer cet accès. Réessaie.");revalidatePath("/admin/equipe");revalidatePath("/admin");}
