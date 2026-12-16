import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {comparePlans} from '../public/v4/compare-worker.mjs';
import {solveEventV4,validateEventV4} from '../src/eventV4Priority.mjs';
import {comparisonInput,publicationPayload,snapshotKey} from '../src/v4Safety.mjs';
import {replacementAlternatives,activeCollection} from '../src/activeReplacement.mjs';
import {matchStrategy,fulfilled,exactTargets} from '../src/tradeStrategyCore.mjs';
const ctx=vm.createContext({console,performance});
vm.runInContext(readFileSync(new URL('../public/algorytmy.js',import.meta.url),'utf8'),ctx);
const V1=ctx.generujAlgorytm;
const names=['D1','D2','D3','D4','R','S','T','U'];
const members=names.map(id=>({id,nazwa:id,krag:1,kragEvent:1}));
function fixture(kind,{gaps=3,competition=true,circle=false}={}){
 const event=kind==='event',talie=Array.from({length:event?7:15},(_,i)=>({id:'T'+(i+1),nazwa:'T'+(i+1),numer:i+1,nagroda_amunicja:i===0?15000:1000,karty:Array.from({length:9},(_,j)=>({nazwa:'C'+(j+1),typ:event||kind==='diamentowe'&&j<5||kind==='złote'&&j<2?'diamentowa':'złota'}))}));
 const posiadane={},duplikaty={},start=kind==='złote'?3:1;
 for(const p of members)for(const t of talie)for(const c of t.karty)posiadane[p.id+'_'+t.id+'_'+c.nazwa]=true;
 const missing=(p,t,c)=>delete posiadane[p+'_T'+t+'_C'+c],dup=(p,t,c)=>duplikaty[p+'_T'+t+'_C'+c]=true;
 for(let i=0;i<gaps;i++){const p='D'+(i+1);missing('R',1,start+i);dup(p,1,start+i);if(competition&&i<3){const r=['S','T','U'][i];missing(r,2+i,start);dup(p,2+i,start);}}
 for(const p of ['R','S','T','U'])if(p!=='R'||!circle){for(let i=1;i<=9;i++)missing(p,event?6:14,i);missing(p,event?7:15,1);}
 return {talie,czlonkowie:members,posiadane,duplikaty};
}
function execute(kind,settings,opts={}){
 const d=fixture(kind,opts),policy={strategy:settings.strategy,receiverIds:names.filter(p=>!settings.excludeR?.includes(p)),donorIds:names.filter(p=>!settings.excludeD?.includes(p)),requestedCounts:settings.targets??{}};
 if(kind==='event'){
  const input={eventEpoch:'synthetic',czlonkowie:members,talieEvent:d.talie,posiadaneEvent:d.posiadane,duplikatyEvent:d.duplikaty,...policy,receiveLimits:policy.requestedCounts};
  const r=solveEventV4(input);validateEventV4(input,r.rows);
  return {received:Object.fromEntries(r.score.received.map(x=>[x.memberId,x.count])),sends:r.rows.length,receivers:r.score.receivers,circles:r.score.circles,rows:r.rows.map(x=>({od:x.donorId,do:x.receiverId})),input};
 }
 const input=comparisonInput(d,kind,null,policy),r=comparePlans(input,V1(input.params),()=>{},150);
 assert.equal(r.v4.valid,true);
 return {...r.v4,rows:r.rows4,input,d};
}
test('mirrored browser and bundled strategy core remain byte identical',()=>assert.equal(readFileSync(new URL('../src/tradeStrategyCore.mjs',import.meta.url),'utf8'),readFileSync(new URL('../public/v4/strategy-core.mjs',import.meta.url),'utf8')));
for(const kind of ['złote','diamentowe','event']){
 test(kind+' MAX PROFIT concentrates a valuable triple, BALANCED/FAIR protect recipients',()=>{
  const results=['max-profit','balanced','fair-play'].map(strategy=>execute(kind,{strategy}));
  assert.deepEqual(results.map(r=>r.receivers),[1,3,3]);assert.equal(results[0].received.R,3);
  assert.deepEqual(results.map(r=>r.sends),[3,3,3]);
 });
 test(kind+' BALANCED permits three cards when no new recipient is available',()=>{
  const r=execute(kind,{strategy:'balanced'},{competition:false});assert.equal(r.received.R,3);assert.equal(r.sends,3);
 });
 test(kind+' each strategy obeys EXACT 2 even when third closes the entire circle',()=>{
  for(const strategy of ['max-profit','balanced','fair-play']){
   const r=execute(kind,{strategy,targets:{R:2}},{circle:true});assert.equal(r.received.R,2);assert.equal(r.circles,0);
  }
 });
 test(kind+' shortfall when only one eligible donor, both switch types independently enforced',()=>{
  for(const strategy of ['max-profit','balanced','fair-play']){
   const r=execute(kind,{strategy,targets:{R:2},excludeD:['D2','D3'],excludeR:['S']});
   assert.equal(r.received.R,1);assert.ok(r.rows.every(x=>!['D2','D3'].includes(x.od)&&x.do!=='S'));
  }
 });
 test(kind+' exact 0, whole circle exception in BALANCED, and hard blocks',()=>{
  const zero=execute(kind,{strategy:'balanced',targets:{R:0}});assert.equal(zero.received.R??0,0);
  const circle=execute(kind,{strategy:'balanced'},{circle:true});assert.equal(circle.circles,1);assert.equal(circle.received.R,3);
  const blocked=execute(kind,{strategy:'max-profit',excludeR:['R'],excludeD:['D1']});assert.equal(blocked.received.R??0,0);assert.ok(blocked.rows.every(x=>x.od!=='D1'));
 });
}
test('EVENT fourth card only if all four close full circle; exact two overrides',()=>{
 const a=execute('event',{strategy:'balanced',targets:{R:4}},{gaps:4,circle:true});assert.equal(a.received.R,4);assert.equal(a.circles,1);
 const b=execute('event',{strategy:'balanced',targets:{R:4}},{gaps:4,circle:false});assert.equal(b.received.R,3);assert.equal(b.circles,0);
 const c=execute('event',{strategy:'max-profit',targets:{R:2}},{gaps:4,circle:true});assert.equal(c.received.R,2);
});
test('global target feasibility reroutes a flexible donor instead of starving a request',()=>{
 const rows=matchStrategy({edges:[['d1','a','x'],['d1','b','y'],['d2','a','x']],caps:{a:1,b:1},targets:{a:1,b:1}});
 assert.equal(fulfilled({a:1,b:1},rows),2);assert.ok(rows.some(r=>r[0]==='d2'&&r[1]==='a'));
});
test('ordinary publication persists policy and rejects violating caps or blocks, even when third closes circle',()=>{
 const r=execute('złote',{strategy:'balanced',targets:{R:2},excludeD:['D4'],excludeR:['U']},{circle:true});
 const request={data:r.d,expected:snapshotKey(r.d),kind:'złote',rows:r.rows,algorithm:'v4',policy:r.input.policy};
 const round=publicationPayload(request);assert.equal(round.replacementPolicy.requestedCounts.R,2);assert.ok(!round.replacementPolicy.donorIds.includes('D4'));
 const full=execute('złote',{strategy:'max-profit'},{circle:true});
 assert.throws(()=>publicationPayload({...request,rows:full.rows}),/dyspozycji/);
 const ctx=activeCollection({...r.d,aktywnaWymiana:round},null,round);
 for(const index of round.wymiany.keys())assert.ok(replacementAlternatives(ctx,round,index).every(x=>x.do!=='U'));
});
test('invalid manual target rejected',()=>{for(const n of [-1,1.5,21,'2'])assert.throws(()=>exactTargets({R:n},names));assert.throws(()=>exactTargets({unknown:2},names));});
test('matching manual count and breadth match exhaustive small graphs',()=>{
 let state=31337;const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 for(let trial=0;trial<100;trial++){
  const ds=['a','b','c','d'],ps=['x','y','z'],caps=Object.fromEntries(ps.map(p=>[p,Math.floor(rnd()*3)])),targets={x:caps.x,y:caps.y},edges=[];
  for(const d of ds)for(const p of ps)for(let k=0;k<2;k++)if(rnd()<.42)edges.push([d,p,String(k)]);
  let plans=[[]];for(const d of ds)plans=plans.flatMap(r=>[r,...edges.filter(e=>e[0]===d).map(e=>[...r,e])]);
  const legal=plans.filter(r=>new Set(r.map(([,p,k])=>JSON.stringify([p,k]))).size===r.length&&ps.every(p=>r.filter(e=>e[1]===p).length<=caps[p]));
  const score=r=>[fulfilled(targets,r),new Set(r.map(e=>e[1])).size,r.length];
  const expected=legal.map(score).sort((a,b)=>b[0]-a[0]||b[1]-a[1]||b[2]-a[2])[0];
  assert.deepEqual(score(matchStrategy({edges,caps,targets})),expected);
 }
});
test('BALANCED and FAIR PLAY differ when efficient two-card deck competes with two other recipients',()=>{
 for(const kind of ['złote','diamentowe','event']){
  // Two different cheap closing opportunities are available; only the expensive two-card closure goes to R.
  const balanced=execute(kind,{strategy:'balanced'},{gaps:2}),fair=execute(kind,{strategy:'fair-play'},{gaps:2});
  assert.equal(balanced.received.R,2);assert.equal(balanced.receivers,1);assert.equal(fair.receivers,2);
 }
});
test('dense 20-member EVENT matching respects exact quotas and caps',()=>{
 const people=Array.from({length:20},(_,i)=>({id:'P'+i,kragEvent:1})),talieEvent=Array.from({length:7},(_,i)=>({id:'T'+i,numer:i+1,nagroda_amunicja:i,karty:Array.from({length:9},(_,j)=>({nazwa:'C'+j,typ:'diamentowa'}))}));
 const posiadaneEvent={},duplikatyEvent={};for(const p of people.slice(0,10))for(const t of talieEvent)for(const c of t.karty){const key=p.id+'_'+t.id+'_'+c.nazwa;posiadaneEvent[key]=duplikatyEvent[key]=true;}
 const input={eventEpoch:'dense',czlonkowie:people,talieEvent,posiadaneEvent,duplikatyEvent,strategy:'fair-play',requestedCounts:{P10:2,P11:2},receiveLimits:{P10:2,P11:2}};
 const start=performance.now(),out=solveEventV4(input);validateEventV4(input,out.rows);assert.equal(out.rows.length,10);assert.equal(out.score.received.find(p=>p.memberId==='P10').count,2);assert.equal(out.score.received.find(p=>p.memberId==='P11').count,2);
 console.log('Dense EVENT strategy ms',Math.round(performance.now()-start));
});
