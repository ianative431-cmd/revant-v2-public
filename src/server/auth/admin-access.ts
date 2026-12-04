import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type AccessRow = { id: string; active?: boolean };
type AccessQuery = { eq:(column:string,value:unknown)=>AccessQuery; is:(column:string,value:null)=>AccessQuery; gt:(column:string,value:string)=>AccessQuery; maybeSingle:()=>PromiseLike<{data:AccessRow|null;error:{message:string}|null}> };
type AccessDb = { from:(table:string)=>{select:(columns:string)=>AccessQuery} };
export function getSessionIdFromAccessToken(accessToken:string):string|null { try { const payload=accessToken.split(".")[1]; if(!payload)return null; const claims=JSON.parse(Buffer.from(payload,"base64url").toString("utf8")) as {session_id?:unknown}; return typeof claims.session_id==="string"&&UUID_RE.test(claims.session_id)?claims.session_id:null; } catch { return null; } }
/** True if this account has ever been bound to the Admin key flow. Fail closed on schema errors. */
export async function hasAdminAccessIdentity(userId:string):Promise<boolean> { const db=createSupabaseAdminClient() as unknown as AccessDb; const {data,error}=await db.from("admin_access_identities").select("id").eq("user_id",userId).maybeSingle(); return Boolean(error||data); }
/** A key-bound account must have a live Supabase session issued after its key was checked. */
export async function hasValidAdminAccessSession(userId:string):Promise<boolean> { const db=createSupabaseAdminClient() as unknown as AccessDb; const {data:identity,error:identityError}=await db.from("admin_access_identities").select("id,active").eq("user_id",userId).maybeSingle(); if(identityError||!identity||!identity.active)return false; const supabase=await createSupabaseServerClient(); const {data:{session},error:sessionError}=await supabase.auth.getSession(); if(sessionError||!session||session.user.id!==userId)return false; const sessionId=getSessionIdFromAccessToken(session.access_token); if(!sessionId)return false; const {data:accessSession,error}=await db.from("admin_access_sessions").select("id").eq("identity_id",identity.id).eq("user_id",userId).eq("session_id",sessionId).is("revoked_at",null).gt("expires_at",new Date().toISOString()).maybeSingle(); return !error&&Boolean(accessSession); }
