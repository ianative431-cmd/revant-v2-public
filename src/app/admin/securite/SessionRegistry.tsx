import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import TeamSessions, { type SessionGroup } from "./TeamSessions";
import "./sessions.css";

type Entry = {
  id: string;
  identity_id: string;
  created_at: string;
  admin_access_identities: { username: string; user_id: string };
  user_id: string;
};

// Called only after the owner and audit permission checks. No bearer or session identifier leaves the server.
export default async function SessionRegistry({ ownerId }: { ownerId: string }) {
  const db = createSupabaseAdminClient() as unknown as SupabaseClient;
  const groups = new Map<string, SessionGroup>();
  let cursor = "";
  const now = new Date().toISOString();
  for (;;) {
    let query = db.from("admin_access_sessions")
      .select("id,identity_id,user_id,created_at,admin_access_identities!inner(username,user_id)")
      .eq("admin_access_identities.active", true).neq("user_id", ownerId)
      .is("revoked_at", null).gt("expires_at", now).order("id").limit(500);
    if (cursor) query = query.gt("id", cursor);
    const { data, error } = await query.returns<Entry[]>();
    if (error || !data) return <TeamSessions groups={[]} unavailable />;
    if (!data.length) break;
    const last = data[data.length - 1].id;
    if (last <= cursor) return <TeamSessions groups={[]} unavailable />;
    cursor = last;
    for (const row of data) {
      const identity = row.admin_access_identities;
      if (!identity || identity.user_id !== row.user_id) continue;
      const current = groups.get(row.identity_id);
      if (current) {
        current.count++;
        if (row.created_at > current.latest) current.latest = row.created_at;
      } else {
        groups.set(row.identity_id, { identity: row.identity_id, name: identity.username, count: 1, latest: row.created_at });
      }
    }
  }
  const entries = Array.from(groups.values()).sort((a, b) => b.latest.localeCompare(a.latest));
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Niamey" });
  return <TeamSessions groups={entries.map(group => ({ ...group, latest: date.format(new Date(group.latest)) }))} unavailable={false} />;
}
