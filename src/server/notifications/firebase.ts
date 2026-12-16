import { env } from "@/lib/env";
import "server-only";
import { sign } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const endpoint = "https://oauth2.googleapis.com/token";
let cached: { token: string; until: number } | undefined;

async function authorize(email: string, privateKey: string) {
  if (cached && cached.until > Date.now()) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const jwt =
    encode({ alg: "RS256", typ: "JWT" }) +
    "." +
    encode({
      iss: email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: endpoint,
      iat: now,
      exp: now + 3600,
    });
  const signature = sign("RSA-SHA256", Buffer.from(jwt), privateKey.replace(/\\n/g, "\n")).toString(
    "base64url",
  );
  const result = await fetch(endpoint, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(3000),
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt + "." + signature,
    }),
  });
  if (!result.ok) throw new Error("FCM authentication failed");
  const auth = await result.json();
  if (typeof auth.access_token !== "string") throw new Error("FCM token unavailable");
  cached = { token: auth.access_token, until: Date.now() + (Number(auth.expires_in) - 90) * 1000 };
  return cached.token;
}

export async function sendAndroidPush(
  userId: string,
  payload: {
    title: string;
    body: string;
    tag: string;
    silent: boolean;
    data: Record<string, string>;
    image?: string;
  },
  urgent: boolean,
) {
  const { project, email, key } = env.firebase();
  if (!project || !email || !key) return { configured: false };
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.from("android_push_tokens").select("token").eq("user_id", userId);
  if (error) throw new Error("FCM registration lookup failed");
  if (!data.length) return { configured: true, accepted: 0, failed: 0 };
  const access = await authorize(email, key);
  const results = await Promise.allSettled(
    data.map(async ({ token }) => {
      const res = await fetch(
        "https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(project) + "/messages:send",
        {
          method: "POST",
          headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
          signal: AbortSignal.timeout(4000),
          body: JSON.stringify({
            message: {
              token,
              notification: {
                title: payload.title,
                body: payload.body,
                ...(payload.image ? { image: payload.image } : {}),
              },
              data: payload.data,
              android: {
                priority: urgent ? "HIGH" : "NORMAL",
                ttl: urgent ? "3600s" : "86400s",
                notification: {
                  tag: payload.tag,
                  channel_id: payload.silent ? "revant_quiet" : "revant_alerts",
                  ...(payload.silent ? {} : { sound: "default" }),
                },
              },
            },
          }),
        },
      );
      if (res.ok) return true;
      if (res.status === 401) cached = undefined;
      const reason = await res.json().catch(() => null);
      if (
        reason?.error?.details?.some((detail: { errorCode?: string }) => detail.errorCode === "UNREGISTERED")
      )
        await db.from("android_push_tokens").delete().eq("user_id", userId).eq("token", token);
      return false;
    }),
  );
  const accepted = results.filter((result) => result.status === "fulfilled" && result.value).length;
  return { configured: true, accepted, failed: results.length - accepted };
}
