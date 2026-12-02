import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../src/versionGuard.js",import.meta.url),"utf8");
const {needsUpdate,pendingConfirmationWrites,withConfirmationWrite,subscribeConfirmationWrites}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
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
