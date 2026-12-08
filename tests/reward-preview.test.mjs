import test from 'node:test';
import assert from 'node:assert/strict';
import {rewardDemo,parseRewardFile,rewardInput} from '../src/rewardPreviewData.mjs';
import {comparePreview} from '../public/v4/reward-preview-worker.mjs';
import {startRewardPreview} from '../src/rewardPreviewController.mjs';
const demo=rewardDemo(),input=rewardInput(demo.collection,'złote');
test('demo and both local file types project only ordinary data',()=>{
 const full={wersja:'2.0',main:{...demo.collection,unrelated:'private'}};
 assert.deepEqual(parseRewardFile(JSON.stringify(full))[0].collection,demo.collection);
 const tm={typ:'family-time-machine',wersja:1,snapshots:[{collection:demo.collection,source:{capturedAt:'2026-12-01'}}]};
 assert.equal(parseRewardFile(JSON.stringify(tm)).length,1);
 for(const x of ['{','{}',JSON.stringify({...tm,snapshots:[]}),JSON.stringify({...tm,snapshots:[{collection:{}}]})])assert.throws(()=>parseRewardFile(x));
});
test('unknown high circle rewards and event blocked',()=>{
 const d=JSON.parse(JSON.stringify(demo.collection));d.czlonkowie[2].krag=6;
 assert.throws(()=>rewardInput(d,'złote'),/K6/);assert.throws(()=>rewardInput(d,'event'));
});
test('actual engine with conflicting references closes circle before AMMO',()=>{
 const a=[{od:'Dawca A',do:'Krąg 134',talia:'Talia demo 1',karta:'Karta 1'}],b=[{od:'Dawca A',do:'Talie',talia:'Talia demo 2',karta:'Karta 1'}];
 const r=comparePreview(input,b,a,0);
 assert.equal(r.v1.ammo,5000);assert.equal(r.next.circles,1);assert.equal(r.next.ammo,500);assert.equal(r.next.diamond_rewards,1);
});
test('controller cancellation discards old result before starting reward worker',async()=>{
 let resolve,spawned=0;const startOld=()=>({promise:new Promise(r=>{resolve=r;}),cancel(){}});
 const j=startRewardPreview(input,{startOld,WorkerClass:class{constructor(){spawned++;}}});j.cancel();resolve({status:'done',result:{phase:'final'}});await Promise.resolve();
 assert.equal((await j.promise).status,'cancelled');assert.equal(spawned,0);
});
test('controller refuses partial previous comparison',async()=>{
 const j=startRewardPreview(input,{startOld:()=>({promise:Promise.resolve({status:'timeout',result:{phase:'candidate'}}),cancel(){}})});
 const out=await j.promise;assert.equal(out.status,'timeout');assert.equal(out.result,null);
});
test('controller uses one isolated reward worker and terminates on completion',async()=>{
 let terminated=0;
 class W{postMessage(m){queueMicrotask(()=>this.onmessage?.({data:{id:m.id,ok:true,result:{v1:{valid:true},old:{valid:true},next:{valid:true},rows1:[],rowsOld:[],rowsNext:[]}}}));}terminate(){terminated++;}}
 const j=startRewardPreview(input,{WorkerClass:W,startOld:()=>({promise:Promise.resolve({status:'done',result:{phase:'final',rows1:[],rows4:[]}}),cancel(){}})});
 assert.equal((await j.promise).status,'done');assert.equal(terminated,1);
});

test('explainer uses actual alternatives and reconciles every player total',()=>{
 const a=[{od:'Dawca A',do:'Krąg 134',talia:'Talia demo 1',karta:'Karta 1'}],b=[{od:'Dawca A',do:'Talie',talia:'Talia demo 2',karta:'Karta 1'}];
 const r=comparePreview(input,b,a,0),x=r.explanation;
 assert.ok(x,r.explanationError);assert.deepEqual(x.metrics,r.next);
 assert.equal(x.references[0].criterion,'circles');assert.equal(x.references[0].delta.ammo,-4500);
 assert.equal(x.players.reduce((n,p)=>n+p.metrics.ammo,0),r.next.ammo);
 const p=x.players.find(p=>p.name==='Krąg 134');assert.equal(p.before,134);assert.equal(p.after,135);assert.equal(p.closed.length,1);assert.equal(p.closed[0].ammo,500);
 const d=x.decisions.find(d=>d.row.do==='Krąg 134');assert.equal(d.removal.delta.circles,1);
 assert.ok(d.replacement);assert.equal(d.replacement.criterion,'circles');
 assert.equal(x.donors.used,r.next.sends);assert.equal(x.donors.maximum,r.donorUtilization.maximum);
});
test('joint deck reward is counted once, removal is counterfactual not additive',()=>{
 const a=[{od:'Dawca A',do:'Krąg 132',talia:'Talia demo 1',karta:'Karta 2'},{od:'Dawca B',do:'Krąg 132',talia:'Talia demo 1',karta:'Karta 3'}];
 const r=comparePreview(input,a,a,0);assert.ok(r.explanation,r.explanationError);
 const p=r.explanation.players.find(p=>p.name==='Krąg 132');assert.equal(p.before,132);assert.equal(p.after,134);assert.equal(p.metrics.ammo,0);assert.equal(p.closed.length,0);
});
