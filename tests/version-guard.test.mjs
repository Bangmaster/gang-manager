import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../src/versionGuard.js",import.meta.url),"utf8");
const {needsUpdate,pendingConfirmationWrites,withConfirmationWrite,subscribeConfirmationWrites,createVersionMonitor,withProtectedOperation,setBattleDraft,pendingBattleDrafts,updateMode,canReloadForUpdate,startProtectedBackup,measurePerformance,readPerformance}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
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

test("Update cannot block work or reload during parallel OCR and save",async()=>{
  let endA,endB;
  const a=withProtectedOperation(()=>new Promise(r=>endA=r));
  const b=withProtectedOperation(()=>new Promise(r=>endB=r));
  assert.equal(updateMode(true,pendingConfirmationWrites(),0),"deferred");
  assert.equal(canReloadForUpdate(),false);
  endA();await a;assert.equal(canReloadForUpdate(),false);
  endB();await b;assert.equal(canReloadForUpdate(),true);
  assert.equal(updateMode(true,0,0),"required");
});
test("Draft keeps update deferred after OCR or failed save until explicitly cleared",async()=>{
  const token={};setBattleDraft(token,true);
  try{
    await assert.rejects(withProtectedOperation(async()=>{throw Error("save failed");}));
    assert.equal(pendingConfirmationWrites(),0);
    assert.equal(pendingBattleDrafts(),1);
    assert.equal(updateMode(true,0,pendingBattleDrafts()),"deferred");
    assert.equal(canReloadForUpdate(),false);
    setBattleDraft(token,true);assert.equal(pendingBattleDrafts(),1);
  }finally{setBattleDraft(token,false);}
  assert.equal(canReloadForUpdate(),true);
  assert.equal(updateMode(true,0,0),"required");
});
test("Draft tracking isolates components and releases only their own lock",()=>{
  const a={},b={};setBattleDraft(a,true);setBattleDraft(b,true);
  try{setBattleDraft(a,false);assert.equal(pendingBattleDrafts(),1);assert.equal(canReloadForUpdate(),false);}
  finally{setBattleDraft(a,false);setBattleDraft(b,false);}
  assert.equal(updateMode(false,0,0),"normal");assert.equal(canReloadForUpdate(),true);
});

 
test("Post-save backup does not block the save result but defers app update until settled",async()=>{
  let endBackup,backup,failures=0;
  const save=withProtectedOperation(async()=>{
    backup=startProtectedBackup("test.backup",()=>new Promise(r=>endBackup=r),()=>failures++);
    assert.equal(pendingConfirmationWrites(),2);
    return "saved";
  });
  assert.equal(await save,"saved");
  assert.equal(pendingConfirmationWrites(),1);
  assert.equal(canReloadForUpdate(),false);
  assert.equal(updateMode(true,pendingConfirmationWrites(),0),"deferred");
  endBackup(true);
  assert.equal(await backup,true);
  assert.equal(pendingConfirmationWrites(),0);
  assert.equal(canReloadForUpdate(),true);
  assert.equal(failures,0);
});
test("A false or rejected backup reports failure once without turning an acknowledged save into a failure",async()=>{
  for(const backup of [async()=>false,async()=>{throw Error("offline");}]){
    let failures=0;
    assert.equal(await startProtectedBackup("test.failure",backup,()=>failures++),false);
    assert.equal(failures,1);
    assert.equal(pendingConfirmationWrites(),0);
    assert.equal(canReloadForUpdate(),true);
    assert.equal(readPerformance().at(-1).ok,false);
  }
});
test("Concurrent post-save backups hold the update guard independently",async()=>{
  let endA,endB;
  const a=startProtectedBackup("test.a",()=>new Promise(r=>endA=r));
  const b=startProtectedBackup("test.b",()=>new Promise(r=>endB=r));
  endA(true);await a;assert.equal(canReloadForUpdate(),false);
  endB(true);await b;assert.equal(canReloadForUpdate(),true);
});
test("Performance diagnostics preserve return values and reject failures, retaining only 20 local entries",async()=>{
  const value={arbitrary:"not retained"};
  assert.equal(await measurePerformance("test.value",async()=>value),value);
  assert.deepEqual(Object.keys(readPerformance().at(-1)).sort(),["label","ms","ok"]);
  await assert.rejects(measurePerformance("test.error",async()=>{throw Error("fail");}));
  assert.equal(readPerformance().at(-1).ok,false);
  for(let i=0;i<24;i++)await measurePerformance("test.ring",async()=>true);
  assert.equal(readPerformance().length,20);
  assert.ok(readPerformance().every(x=>x.ok===true&&x.ms>=0));
  const list=readPerformance();list[0].label="mutated";
  assert.equal(readPerformance()[0].label,"test.ring");
});
