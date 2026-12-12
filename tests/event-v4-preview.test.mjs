import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as adapter from '../src/eventV4PreviewInput.mjs';
import * as controller from '../src/eventV4PreviewController.mjs';
import * as engine from '../src/eventV4Priority.mjs';
import {demoFixture,approveSyntheticIdentity} from '../src/eventV4Demo.mjs';
function register(test,assert,adapter,controller,engine,demo){
 const fixture=()=>demo();
 test("detached EVENT snapshot, exact epoch, verified history only",()=>{const d=fixture(),p=adapter.prepareEventPreview(d);assert.equal(p.verifiedMembers,8);assert.equal(p.input.eventEpoch,"synthetic-v1");assert.ok(p.input.engagement.P2>p.input.engagement.P3);d.eventData.posiadaneEvent.changed=true;assert.equal(p.input.posiadaneEvent.changed,undefined);assert.throws(()=>adapter.prepareEventPreview({...d,eventData:{...d.eventData,eventEpoch:"legacy"}}));});
 test("unverified membership and reused nickname before verified join stay neutral",()=>{const d=fixture();assert.ok(Object.values(adapter.prepareEventPreview({...d,memberSince:{}}).input.engagement).every(v=>v===.5));const p=adapter.prepareEventPreview({...d,memberSince:{...d.memberSince,P2:d.now}});assert.equal(p.input.engagement.P2,.5);assert.equal(p.signal.periods.season.details.P2.levelKnown,0)});
 test("conflicting same timestamp levels ignored without mutating evidence",()=>{const d=fixture();d.walki.push({...d.walki[0],id:"conflict",gracze:[{nazwa:"TEST 2",poziomAkt:999,bylNaWalce:true}]});const before=JSON.stringify(d.walki);const p=adapter.prepareEventPreview(approveSyntheticIdentity(d));assert.equal(p.signal.periods.season.details.P2.levelKnown,1);assert.equal(JSON.stringify(d.walki),before)});
 test("preview controller revalidates legal worker result and replaces forged score",async()=>{const p=adapter.prepareEventPreview(fixture()),r=engine.solveEventV4(p.input);let closed=0;const w={terminate(){closed++},postMessage(){this.onmessage({data:{type:"result",result:{...r,score:{circles:999}}}})}};const out=await controller.startEventPreview(p.input,{workerFactory:()=>w}).promise;assert.equal(out.status,"done");assert.equal(out.result.score.circles,r.score.circles);assert.equal(closed,1)});
 test("invalid worker result fails closed; cancel ignores late responses",async()=>{const p=adapter.prepareEventPreview(fixture());let closed=0;const w={terminate(){closed++},postMessage(){}};const j=controller.startEventPreview(p.input,{workerFactory:()=>w});const old=w.onmessage;j.cancel();old({data:{type:"result",result:engine.solveEventV4(p.input)}});assert.equal((await j.promise).status,"cancelled");assert.equal(closed,1);const w2={terminate(){},postMessage(){this.onmessage({data:{type:"result",result:{rows:[{donorId:"bad"}]}}})}};assert.equal((await controller.startEventPreview(p.input,{workerFactory:()=>w2}).promise).status,"error")});
 test("worker timeout terminates without a result",async()=>{let closed=0;const w={terminate(){closed++},postMessage(){}};const r=await controller.startEventPreview(adapter.prepareEventPreview(fixture()).input,{workerFactory:()=>w,timeoutMs:10}).promise;assert.equal(r.status,"timeout");assert.equal(r.result,null);assert.equal(closed,1)});
 test("controller accepts guarded result and rejects invalid guard metadata",async()=>{
  const p=adapter.prepareEventPreview(fixture()),r=engine.solveEventV4(p.input,{maxStates:1});assert.ok(r.search.strategyGuard);
  const run=result=>controller.startEventPreview(p.input,{maxStates:1,workerFactory:()=>({terminate(){},postMessage(){this.onmessage({data:{type:"result",result}})}})}).promise;
  assert.equal((await run(r)).status,"done");
  const guard=r.search.strategyGuard;
  for(const patch of [null,{...guard,totalStates:3},{...guard,baselineVector:guard.baselineVector.map((v,i)=>i===0?v+1:v)},{...guard,selected:"invalid"}]){
   assert.equal((await run({...r,search:{...r.search,strategyGuard:patch}})).status,"error");
  }
 });
}
register(test,assert,adapter,controller,engine,demoFixture);
