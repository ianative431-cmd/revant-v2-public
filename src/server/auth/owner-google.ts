import "server-only";
import { cookies } from "next/headers";
import { createHmac, randomBytes } from "node:crypto";
import { safeDigestEqual } from "./super-admin";
import type { loadOwner } from "./owner";
type Owner = NonNullable<Awaited<ReturnType<typeof loadOwner>>>;
const prefix = process.env.NODE_ENV === "production" ? "__Host-" : "";
const proofCookie = prefix + "revant-enroll";
const flowCookie = prefix + "revant-google-pkce";
const options = {
  secure: process.env.NODE_ENV === "production",
  httpOnly: true,
  path: "/",
  sameSite: "lax" as const,
  maxAge: 600,
};
function signature(owner: Owner, purpose: string, value: string, expiry: number) {
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update(
      JSON.stringify(["owner-google-v1", purpose, owner.uid, owner.googleId, owner.email, value, expiry]),
    )
    .digest("hex");
}
export async function setEnrollmentCookie(owner: Owner, stage: "start" | "verified") {
  const jar = await cookies();
  const name = stage === "start" ? flowCookie : proofCookie;
  const value = randomBytes(32).toString("base64url");
  const expiry = Date.now() + options.maxAge * 1000;
  jar.set(name, [value, expiry, signature(owner, name, value, expiry)].join("."), options);
  return value;
}
async function read(owner: Owner, name: string) {
  if (owner.version !== undefined || !owner.googleId) return null;
  const token = (await cookies()).get(name)?.value;
  if (!token || !/^[-_a-zA-Z0-9]{43}\.\d{13}\.[a-f0-9]{64}$/.test(token)) return null;
  const [value, expiry, mac] = token.split(".");
  return Number(expiry) > Date.now() && safeDigestEqual(signature(owner, name, value, Number(expiry)), mac)
    ? value
    : null;
}
export async function hasEnrollment(owner: Owner) {
  return Boolean(await read(owner, proofCookie));
}
export async function consumeVerifier(owner: Owner) {
  const verifier = await read(owner, flowCookie);
  (await cookies()).set(flowCookie, "", { ...options, maxAge: 0 });
  return verifier;
}
export async function clearEnrollment() {
  (await cookies()).set(proofCookie, "", { ...options, maxAge: 0 });
}
