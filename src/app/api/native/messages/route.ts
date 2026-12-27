import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getRequiredConsentVersions, hasCurrentLegalConsent } from "@/server/legal/consent";
import { checkRateLimit } from "@/server/security/rate-limit";
import { blockedPeers, enabledAccounts, insertText, resolveChat, sellerFields, validId,
  type Seller, type Thread } from "@/server/messages/direct";

const PAGE = 60;
type Entry = { id: string; body: string | null; sender_id: string; created_at: string };
type Preview = Thread & { shops: Seller | null; messages: Entry[]; updated_at: string };

function reply(status: number, data: object = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", "Vary": "Authorization" } });
}
const unavailable = () => reply(404, { error: "unavailable" });
const invalid = () => reply(400, { error: "invalid" });

function publicClientKey() {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key) return null;
  if (key.startsWith("sb_publishable_")) return key;
  try {
    const payload = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8"));
    return payload.role === "anon" ? key : null;
  } catch { return null; }
}

function summary(shop: Seller, buyer = true, thread = "") {
  return {
    shopId: shop.id, name: buyer ? shop.name : "Acheteur · " + thread.slice(0,6),
    city: buyer ? shop.city : shop.name, logo: buyer ? shop.logo_url : null, asBuyer: buyer,
  };
}

function entry(row: Entry, who: string) {
  return { id: row.id, text: row.body ?? "Élément partagé", mine: row.sender_id === who, at: row.created_at };
}

async function sellers(db: SupabaseClient, user: string, offset: number) {
  const { data, error } = await db.from("shops").select(sellerFields).eq("status","active")
    .order("name").order("id").range(offset,offset + PAGE - 1).returns<Seller[]>();
  if (error) throw error;
  const ids = data.map(s => s.owner_id);
  const [active, blocked] = await Promise.all([enabledAccounts(ids), blockedPeers(db,user,ids)]);
  return reply(200, {
    sellers: data.filter(s => s.owner_id !== user && active.has(s.owner_id) && !blocked.has(s.owner_id))
      .map(s => summary(s)),
    more: data.length === PAGE, next: offset + data.length,
  });
}

async function inbox(db: SupabaseClient, user: string, offset: number) {
  const { data, error } = await db.from("conversations")
    .select("id,buyer_id,seller_id,shop_id,updated_at,shops!inner(id,name,owner_id,city,logo_url),messages(id,body,sender_id,created_at)")
    .eq("shops.status","active").or("buyer_id.eq." + user + ",seller_id.eq." + user)
    .order("updated_at", { ascending: false }).order("id")
    .order("created_at", { referencedTable: "messages", ascending: false })
    .limit(1,{ referencedTable: "messages" }).range(offset,offset + PAGE - 1).returns<Preview[]>();
  if (error) throw error;
  const peer = (t: Preview) => t.buyer_id === user ? t.seller_id : t.buyer_id;
  const peers = data.map(peer);
  const [active, blocked] = await Promise.all([enabledAccounts(peers), blockedPeers(db,user,peers)]);
  const threads = data.flatMap(t => {
    if (!t.shops || t.shops.owner_id !== t.seller_id || peer(t) === user || !active.has(peer(t)) || blocked.has(peer(t))) return [];
    const last = t.messages[0];
    return [{ ...summary(t.shops,t.buyer_id === user,t.id), conversation: t.id,
      last: last ? entry(last,user) : null, at: last?.created_at ?? t.updated_at }];
  });
  return reply(200, { threads, more: data.length === PAGE, next: offset + data.length });
}

async function handle(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = publicClientKey();
  if (!url || !key) return reply(503);
  const get = request.method === "GET";
  const params = new URL(request.url).searchParams;
  const view = params.get("view");
  if (get && view === "config") {
    // Only public client configuration, identical to the web application.
    return reply(200, { url, key, documents: getRequiredConsentVersions() });
  }
  const header = request.headers.get("authorization") ?? "";
  if (!/^Bearer [A-Za-z0-9._-]{32,8192}$/.test(header)) return reply(401);
  const db = createClient(url, key, { global: { headers: { Authorization: header } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data: { user }, error } = await db.auth.getUser(header.slice(7));
  if (error || !user) return reply(error?.status && error.status >= 500 ? 503 : 401);
  if (!hasCurrentLegalConsent(user)) return reply(403, { error: "consent", documents: getRequiredConsentVersions() });
  const id = user.id;
  const own = await db.from("profiles").select("is_suspended").eq("id",id).maybeSingle();
  if (own.error) throw own.error;
  if (own.data?.is_suspended !== false || user.is_anonymous) return reply(403, { error: "account" });
  if (get) {
    const offset = Number(params.get("offset") ?? "0");
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 10000000) return invalid();
    if (view === "sellers") return sellers(db,id,offset);
    if (view === "inbox") return inbox(db,id,offset);
    if (view !== "thread") return invalid();
    const contact = await resolveChat(db,id,{shop: params.get("shop") || undefined,
      conversation: params.get("conversation") || undefined});
    if (!contact) return unavailable();
    const { thread, store, asBuyer } = contact;
    const base = { ...summary(store,asBuyer,thread?.id), conversation: thread?.id ?? null };
    if (!thread) return reply(200,{...base, messages: [], more: false});
    const items = await db.from("messages").select("id,body,sender_id,created_at")
      .eq("conversation_id",thread.id).order("created_at",{ascending:false}).order("id",{ascending:false})
      .range(offset, offset + PAGE - 1).returns<Entry[]>();
    if (items.error) throw items.error;
    return reply(200,{ ...base, messages: items.data.map(i => entry(i,id)), more: items.data.length === PAGE });
  }

  if (request.headers.get("x-revant-action") !== "message" ||
      request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json") return reply(403);
  const size = Number(request.headers.get("content-length"));
  if (!Number.isInteger(size) || size <= 0 || size > 16384) return invalid();
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") return invalid();
  const { shop, conversation, action, clientId } = payload;
  const body = typeof payload.body === "string" ? payload.body.trim() : "";
  if (action !== "block" && action !== "send") return invalid();
  if (action === "send" && (!validId(clientId) || !body || body.length > 2000)) return invalid();
  if (action === "block" && !validId(conversation)) return invalid();
  if (!(await checkRateLimit("message:" + id, 40, 60))) return reply(429);
  const contact = await resolveChat(db,id,{shop,conversation},action === "send");
  if (!contact?.thread) return unavailable();
  if (action === "block") {
    const row = await db.from("user_blocks").insert({blocker_id:id,blocked_id:contact.peer});
    if (row.error && row.error.code !== "23505") throw row.error;
    return reply(200,{ blocked:true });
  }
  const message = await insertText(db,id,contact.thread.id,clientId,body);
  if (!message) return reply(409);
  return reply(200,{conversation:contact.thread.id,message:entry(message,id)});
}

async function safe(request: Request) {
  try { return await handle(request); } catch { return reply(503,{error:"temporary"}); }
}
export { safe as GET, safe as POST };
