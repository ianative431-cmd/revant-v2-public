import test from "node:test";
import assert from "node:assert/strict";
import { classifyStatus, classifyHttp, checkHealth, HEALTH_TARGETS } from "../src/app/admin/ressources/health.mjs";
test("red indicates actual observed failure, unknown is not a healthy signal", () => {
  assert.equal(classifyStatus("critical").level,"error");
  assert.equal(classifyStatus("minor").level,"warning");
  assert.equal(classifyStatus("none").level,"ok");
  assert.equal(classifyStatus(undefined).level,"unknown");
  assert.equal(classifyHttp(503,100).level,"error");
  assert.equal(classifyHttp(403,100).level,"unknown");
  assert.equal(classifyHttp(200,4000).level,"warning");
});
test("status fetch failure is unknown rather than falsely attributing a provider outage",async()=>{
  const result=await checkHealth(HEALTH_TARGETS[0], async()=>{throw Error("timeout");});
  assert.equal(result.level,"unknown");
  assert.equal(result.id,"supabase");
});
test("status feed and HTTP endpoint are separate observations",async()=>{
  const global=await checkHealth(HEALTH_TARGETS[0], async()=>new Response(JSON.stringify({status:{indicator:"major"}})));
  const http=await checkHealth(HEALTH_TARGETS[3], async()=>new Response("ok"));
  assert.equal(global.level,"error");
  assert.equal(http.level,"ok");
  assert.notEqual(global.scope,http.scope);
});
