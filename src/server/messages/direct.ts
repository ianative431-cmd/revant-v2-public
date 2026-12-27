import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const validId = (s: unknown): s is string =>
  typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);

export type Seller = { id: string; name: string; owner_id: string; city: string | null; logo_url: string | null };
export type Thread = { id: string; buyer_id: string; seller_id: string; shop_id: string };
export const sellerFields = "id,name,owner_id,city,logo_url";
export const participants = "id,buyer_id,seller_id,shop_id";

// Profile RLS only exposes the current account. Resolve eligibility for owners
// of public shops and actual conversation participants, never profile details.
export async function enabledAccounts(ids: string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Set<string>();
  const { data, error } = await createSupabaseAdminClient()
    .from("profiles").select("id").in("id", unique).eq("is_suspended", false);
  if (error) throw error;
  return new Set((data ?? []).map(p => p.id));
}

export async function blockedPeers(db: SupabaseClient, user: string, peers: string[]) {
  if (!peers.length) return new Set<string>();
  const [outgoing, incoming] = await Promise.all([
    db.from("user_blocks").select("blocked_id").eq("blocker_id", user).in("blocked_id", peers),
    db.from("user_blocks").select("blocker_id").eq("blocked_id", user).in("blocker_id", peers),
  ]);
  if (outgoing.error || incoming.error) throw new Error("blocks unavailable");
  return new Set<string>([...outgoing.data.map(b => b.blocked_id), ...incoming.data.map(b => b.blocker_id)]);
}

export async function resolveChat(
  db: SupabaseClient, user: string, target: { shop?: string; conversation?: string }, create = false
) {
  const { shop, conversation } = target;
  if (Boolean(shop) === Boolean(conversation) || !validId(shop || conversation)) return null;
  let thread: Thread | null = null;
  if (conversation) {
    const result = await db.from("conversations").select(participants).eq("id", conversation).maybeSingle<Thread>();
    if (result.error) throw result.error;
    thread = result.data;
    if (!thread || (thread.buyer_id !== user && thread.seller_id !== user)) return null;
  }
  const shopId = thread?.shop_id ?? shop;
  if (!validId(shopId)) return null;
  const result = await db.from("shops").select(sellerFields).eq("id", shopId).eq("status","active").maybeSingle<Seller>();
  if (result.error) throw result.error;
  const store = result.data;
  if (!store || (thread && thread.seller_id !== store.owner_id)) return null;
  const buyer = thread?.buyer_id ?? user;
  const peer = user === buyer ? store.owner_id : buyer;
  if (!validId(peer) || peer === user) return null;
  const [active, blocked] = await Promise.all([enabledAccounts([user, peer]), blockedPeers(db,user,[peer])]);
  if (!active.has(user) || !active.has(peer) || blocked.has(peer)) return null;
  if (!conversation) {
    const key = { buyer_id: user, seller_id: store.owner_id, shop_id: store.id };
    const find = () => db.from("conversations").select(participants).match(key).maybeSingle<Thread>();
    let found = await find();
    if (!found.error && !found.data && create) {
      found = await db.from("conversations").insert(key).select(participants).maybeSingle<Thread>();
      if (found.error?.code === "23505") found = await find();
    }
    if (found.error) throw found.error;
    thread = found.data;
  }
  return { store, thread, peer, asBuyer: user === buyer };
}

export async function insertText(db: SupabaseClient, user: string, thread: string, id: string, body: string) {
  if (!validId(id) || !validId(thread) || !body.trim() || body.length > 2000) return null;
  const columns = "id,body,sender_id,created_at";
  const inserted = await db.from("messages").insert({
    id, sender_id: user, conversation_id: thread, type: "text", body: body.trim(),
  }).select(columns).single();
  if (!inserted.error) return inserted.data;
  if (inserted.error.code !== "23505") throw inserted.error;
  // An interrupted response can safely be retried with the same message ID.
  const old = await db.from("messages").select(columns).eq("id",id)
    .eq("conversation_id",thread).eq("sender_id",user).maybeSingle();
  if (old.error) throw old.error;
  return old.data?.body === body.trim() ? old.data : null;
}
