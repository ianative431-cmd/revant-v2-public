import { env } from "@/lib/env";
import { createClient } from "@supabase/supabase-js";
import { getCurrentUser } from "@/server/auth/session";
import { hasCurrentLegalConsent } from "@/server/legal/consent";

async function handle(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Connexion requise" }, { status: 401 });
  if (request.method !== "DELETE" && !hasCurrentLegalConsent(user))
    return Response.json({error:"Vérifie les conditions du compte."},{status:403});
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return Response.json({ configured: false }, { status: 503 });
  const fcm = env.firebase();
  const configured = !!(process.env.NOTIFICATION_WEBHOOK_SECRET && fcm.project && fcm.email && fcm.key);
  if (request.method === "GET")
    return Response.json({ configured, userId: user.id }, { headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  const token = body?.token;
  if (typeof token !== "string" || !/^[A-Za-z0-9_:-]{40,512}$/.test(token) || body.userId !== user.id)
    return Response.json({ error: "Appareil invalide" }, { status: 400 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  if (body.checkOnly === true) {
    const { data, error } = await db
      .from("android_push_tokens")
      .select("user_id")
      .eq("user_id", user.id)
      .eq("token", token)
      .maybeSingle();
    return Response.json({ registered: !!data }, { status: error ? 503 : 200 });
  }
  if (request.method === "DELETE") {
    const { error } = await db.from("android_push_tokens").delete().eq("user_id", user.id).eq("token", token);
    return Response.json({ success: !error }, { status: error ? 500 : 200 });
  }
  if (!configured) return Response.json({ configured: false }, { status: 503 });
  const { error } = await db
    .from("android_push_tokens")
    .upsert({ user_id: user.id, token, updated_at: new Date().toISOString() }, { onConflict: "token" });
  return Response.json({ success: !error }, { status: error ? 500 : 200 });
}
export { handle as GET, handle as POST, handle as DELETE };
