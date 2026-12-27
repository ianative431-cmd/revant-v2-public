import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { runInNewContext } from "node:vm";

function load(path, imports) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL("../src/" + path + ".ts", import.meta.url), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  runInNewContext(code, { exports, require: (k) => imports[k], Buffer, Response, URL,
    process:{env:{NEXT_PUBLIC_SUPABASE_URL:"https://example.com", NEXT_PUBLIC_SUPABASE_ANON_KEY:"sb_publishable_test"}} });
  return exports;
}

function fixture() {
  const user=randomUUID(), owner=randomUUID(), shop=randomUUID();
  const rows={
    shops:[{id:shop,owner_id:owner,status:"active",name:"Test"}],
    profiles:[user,owner].map(id=>({id,is_suspended:false})),
    conversations:[], messages:[], user_blocks:[],
  };
  const db={auth:{getUser:async()=>({data:{user:{id:user}}})},from(table){
    const filters=[];
    let insert;
    function finish(single) {
      if (insert) {
        if (rows[table].some(row=>row.id===insert.id)) return {error:{code:"23505"}};
        const row={id:randomUUID(),...insert};
        rows[table].push(row);
        return {data:row};
      }
      const data=rows[table].filter(row=>filters.every(f=>f(row)));
      return {data:single ? data[0]??null : data};
    }
    return {
      select(){return this}, insert(row){insert=row;return this},
      eq(k,v){filters.push(row=>row[k]===v);return this},
      match(obj){for(const [k,v] of Object.entries(obj)) this.eq(k,v);return this},
      in(k,vs){filters.push(row=>vs.includes(row[k]));return this},
      single(){return finish(true)},maybeSingle(){return finish(true)},
      then(resolve){resolve(finish(false))},
    };
  }};
  const direct=load("server/messages/direct",{"@/lib/supabase/admin":{createSupabaseAdminClient:()=>db}});
  const route=load("app/api/native/messages/route",{
    "@/server/messages/direct":direct, "@supabase/supabase-js":{createClient:()=>db},
    "@/server/security/rate-limit":{checkRateLimit:async()=>true},
    "@/server/legal/consent":{hasCurrentLegalConsent:()=>true,getRequiredConsentVersions:()=>({})},
  });
  return {user,owner,shop,db,rows,route,...direct};
}
test("direct chat requires a live shop, two active accounts and no blocks in either direction",async()=>{
  const {db,rows,user,shop,owner,resolveChat}=fixture();
  const check=()=>resolveChat(db,user,{shop},true);
  assert.equal(await resolveChat(db,owner,{shop},true),null);
  rows.shops[0].status="closed";
  assert.equal(await check(),null);
  rows.shops[0].status="active";
  rows.profiles[1].is_suspended=true;
  assert.equal(await check(),null);
  rows.profiles[1].is_suspended=false;
  for(const [blocker_id,blocked_id] of [[user,owner],[owner,user]]) {
    rows.user_blocks=[{blocker_id,blocked_id}];
    assert.equal(await check(),null);
  }
  assert.equal(rows.conversations.length,0);
});
test("preview needs no product, retry creates one message, only participants can reply",async()=>{
  const {db,rows,user,shop,owner,route,resolveChat}=fixture();
  const url="https://example.com/api/native/messages?view=thread&shop="+shop;
  const headers={authorization:"Bearer "+"a".repeat(40)};
  assert.equal((await route.GET(new Request(url))).status,401);
  const preview=await route.GET(new Request(url,{headers}));
  assert.equal(preview.status,200);
  assert.equal(rows.conversations.length,0);
  const clientId=randomUUID();
  const send=body=>{
    const data=JSON.stringify({action:"send",shop,clientId,body});
    return route.POST(new Request(url,{method:"POST",headers:{...headers,"content-type":"application/json",
      "x-revant-action":"message","content-length":String(Buffer.byteLength(data))},body:data}));
  };
  assert.equal((await send(" ")).status,400);
  assert.equal((await send("a".repeat(2001))).status,400);
  assert.equal((await send("Bonjour")).status,200);
  assert.equal((await send("Bonjour")).status,200);
  assert.equal((await send("Autre texte")).status,409);
  assert.equal(rows.messages.length,1);
  assert.equal(rows.conversations.length,1);
  const conversation=rows.conversations[0].id;
  assert.equal(await resolveChat(db,randomUUID(),{conversation}),null);
  assert.equal((await resolveChat(db,owner,{conversation})).peer,user);
  assert.equal((await resolveChat(db,user,{conversation})).peer,owner);
  rows.shops[0].owner_id=randomUUID();
  assert.equal(await resolveChat(db,user,{conversation}),null);
});
