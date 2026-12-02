import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../src/versionGuard.js",import.meta.url),"utf8");
const {needsUpdate,pendingConfirmationWrites,withConfirmationWrite,subscribeConfirmationWrites,createVersionMonitor}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
const a="12345678-1234-1234-1234-123456789abc",b="abcdefab-1234-1234-1234-123456789abc";
test("Detects new version, not same or invalid responses",()=>{
  assert.equal(needsUpdate(a,{id:b}),true);
  assert.equal(needsUpdate(a,{id:a}),false);
  for(const x of [null,{}, {id:"bad"}, {id:123}])assert.equal(needsUpdate(a,x),false);
  assert.equal(needsUpdate(undefined,{id:b}),false);
});
test("Pending confirmation remains blocked until all work completes",async()=>{
  let finish;
  const observed=[];
  const unsubscribe=subscribeConfirmationWrites(n=>observed.push(n));
  const first=withConfirmationWrite(()=>new Promise(r=>{finish=r;}));
  assert.equal(pendingConfirmationWrites(),1);
  await withConfirmationWrite(async()=>{assert.equal(pendingConfirmationWrites(),2);});
  assert.equal(pendingConfirmationWrites(),1);
  finish();await first;
  assert.equal(pendingConfirmationWrites(),0);
  assert.deepEqual(observed,[1,2,1,0]);
  unsubscribe();
});
test("Failed confirmation releases update block",async()=>{
  await assert.rejects(withConfirmationWrite(async()=>{throw Error("failure");}));
  assert.equal(pendingConfirmationWrites(),0);
});

test("Version monitor checks immediately on wake, even after hidden poll",async()=>{
  let visible=false,calls=0;const results=[];
  const m=createVersionMonitor({current:a,visible:()=>visible,fetchVersion:async()=>{calls++;return {id:b};},onResult:r=>results.push(r),now:()=>123});
  await m.check();assert.equal(calls,0);
  visible=true;await m.check(true);assert.equal(calls,1);assert.equal(results[0].update,true);assert.equal(results[0].checkedAt,123);
});
test("Wake during pending version check queues a fresh check and update stays latched",async()=>{
  let release,calls=0;const results=[];
  const m=createVersionMonitor({current:a,fetchVersion:async()=>{calls++;if(calls===1)return await new Promise(r=>release=r);return {id:calls===2?b:a};},onResult:r=>results.push(r)});
  const first=m.check();await m.check(true);release({id:a});await first;await Promise.resolve();await Promise.resolve();
  assert.equal(calls,2);assert.equal(results.at(-1).update,true);
  await m.check();assert.equal(results.at(-1).update,true);m.stop();await m.check(true);assert.equal(calls,3);
});
test("Failed version request is visible and next request can detect update",async()=>{
  let calls=0;const results=[];
  const m=createVersionMonitor({current:a,fetchVersion:async()=>{if(++calls===1)throw Error("offline");return {id:b};},onResult:r=>results.push(r)});
  await m.check();assert.equal(results[0].error,"offline");assert.equal(results[0].update,false);
  await m.check(true);assert.equal(results[1].error,null);assert.equal(results[1].update,true);
});
