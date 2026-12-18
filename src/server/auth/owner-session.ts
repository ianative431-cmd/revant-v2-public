import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { matchesOwnerProof, ownerProof } from "./owner-credentials.mjs";

export const ownerCookie = process.env.NODE_ENV === "production" ? "__Host-revant-owner" : "revant-owner";
export async function issueOwnerProof(uid: string, sid: string, version: string) {
  const maxAge = 12 * 60 * 60;
  const expiry = Date.now() + maxAge * 1000;
  const mac = ownerProof(process.env.SUPABASE_SERVICE_ROLE_KEY!, uid, sid, version, expiry);
  (await cookies()).set(ownerCookie, expiry + "." + mac, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}
// Deduplicate layout and page verification within this render only.
export const verifiedOwnerSession = cache(async (uid: string, version: unknown) => {
  const token = (await cookies()).get(ownerCookie)?.value;
  if (!token || typeof version !== "string") return false;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data || data.claims.sub !== uid) return false;
  return matchesOwnerProof(
    token,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    uid,
    data.claims.session_id,
    version,
  );
});
