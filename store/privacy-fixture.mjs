import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const seller = crypto.randomUUID(),
  buyer = crypto.randomUUID(),
  thread = crypto.randomUUID();
const one = async (q, args = []) => Object.values((await db.query(q, args)).rows[0])[0];
const proc = (op, id = null) => one("select public.customer_privacy_request($1,$2)", [op, id]);
const asUser = (id) => db.exec("reset role; set role authenticated; set app.viewer='" + id + "'");
async function check() {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create table user_roles(user_id uuid,role text);
 create table conversations(id uuid primary key,buyer_id uuid,seller_id uuid);
 create table messages(sender_id uuid, conversation_id uuid);
 alter table messages enable row level security;alter table conversations enable row level security;
 grant usage on schema auth to authenticated;
 grant select,insert on messages,conversations to authenticated;
 create function auth.uid() returns uuid language sql stable as $$ select current_setting('app.viewer')::uuid $$;
 create function public.current_user_is_admin_team_member() returns boolean language sql as $$select false$$;`);
  for (const f of ["20261114133000_add_user_blocks", "20261221120000_marketplace_privacy_requests"])
    await db.exec(fs.readFileSync("supabase/migrations/" + f + ".sql", "utf8"));
  await db.query("insert into auth.users values($1),($2)", [seller, buyer]);
  await asUser(buyer);
  assert.equal((await proc("status")).status, "none");
  const req = await proc("request");
  assert.equal(req.status, "requested");
  assert.equal((await proc("request")).id, req.id);
  assert.equal((await proc("cancel", req.id)).status, "cancelled");
  const fresh = await proc("request");
  assert.notEqual(fresh.id, req.id);
  await db.exec("reset role;set role service_role");
  await db.query(
    "update privacy_requests set status='reviewing',reviewed_by=$1,reviewed_at=now() where id=$2",
    [seller, fresh.id],
  );
  await asUser(buyer);
  assert.ok(Date.parse((await proc("status")).reviewed_at));
  assert.equal((await proc("cancel", fresh.id)).status, "reviewing");
  await db.query("insert into conversations values($1,$2,$3)", [thread, buyer, seller]);
  await db.query("insert into messages values ($1,$2)", [buyer, thread]);
  await db.query("insert into user_blocks(blocker_id,blocked_id)values($1,$2)", [buyer, seller]);
  assert.equal(await one("select count(*)::int from messages"), 0);
  await asUser(seller);
  assert.equal(await one("select count(*)::int from conversations"), 0);
  assert.equal((await proc("status")).status, "none");
  await asUser(buyer);
  await db.query("delete from user_blocks where blocked_id=$1", [seller]);
  assert.equal(await one("select count(*)::int from messages"), 1);
  await db.exec("reset role");
  assert.equal(await one("select count(*)::int from auth.users"), 2);
  console.log(
    "OK · dépôt, déduplication, annulation, suivi super admin, conversations masquées puis restaurées, aucun compte supprimé",
  );
  await db.close();
}
check().catch((e) => {
  console.error(e.message, e.where);
  process.exitCode = 1;
});
