import test from 'node:test';
import assert from 'node:assert/strict';
import {demoFixture} from '../src/eventV4Demo.mjs';
import {prepareEventCollections} from '../src/eventV4LiveData.mjs';
import {prepareEventPreview} from '../src/eventV4PreviewInput.mjs';
import {solveEventV4,compareEventScores} from '../src/eventV4Priority.mjs';
import {makeEventPublicationRequest,planEventPublication} from '../src/eventV4Publication.mjs';
import {planEventLifecycle,guardEventRestore,prepareEventReplacementEvaluator} from '../src/eventV4Lifecycle.mjs';
import {eventAlternatives} from '../src/eventV4Alternatives.mjs';
const admin={login:'tester',rola:'admin'},dep={login:'deputy',rola:'zastepca'};
function fixture(lastRound=false){
 const d=demoFixture(),main={czlonkowie:d.members,walki:d.walki,aktywnaWymiana:null},season={seasonId:'S1',seasonStart:d.seasonStart},now=d.now;
 const filters={lastRound,receiverIds:d.members.map(p=>p.id),donorIds:d.members.map(p=>p.id),activeDeckIds:d.eventData.talieEvent.map(t=>t.id),receiveLimits:{}};
 const {data}=prepareEventCollections({gangData:main,eventData:d.eventData}),p=prepareEventPreview({...data,...filters,continuity:{source:{...season,now,walki:main.walki,ready:true},approvals:[]}});
 const request=makeEventPublicationRequest({main,event:d.eventData,season,signalAt:now,filters,previewInput:p.input,rows:solveEventV4(p.input).rows,ready:true});
 main.aktywnaWymiana={...planEventPublication({main,event:d.eventData,season,request,now,ready:true}),idRozpiski:'round1',wersjaRozpiski:0,potwierdzoneTs:{},logiPotwierdzen:{}};
 return {main,event:d.eventData,season,ready:true};
}
const w=x=>x.main.aktywnaWymiana;
const req=(x,action='confirm',rowId=w(x).wymiany[0].rowId)=>({id:w(x).idRozpiski,revision:w(x).wersjaRozpiski,action,rowId});
const plan=(x,r=req(x),actor=admin)=>planEventLifecycle({...x,request:r,actor});
function confirm(x,row){
 const p=plan(x,req(x,'confirm',row.rowId),{login:row.od,rola:'czlonek'});
 assert.equal(p.kind,'confirm');w(x).potwierdzone[row.od]=true;w(x).potwierdzoneTs[row.od]=1;w(x).wersjaRozpiski=p.revision;x.event.posiadaneEvent[p.cardKey]=true;return p;
}
test('confirm returns stable receiver card key and revision, no mutation or donor deletion; both modes',()=>{for(const lastRound of [false,true]){const x=fixture(lastRound),before=JSON.stringify(x),r=w(x).wymiany[0],p=plan(x,req(x),{login:r.od,rola:'czlonek'});assert.equal(p.cardKey,r.receiverId+'_'+r.deckId+'_'+r.karta);assert.equal(p.revision,1);assert.equal(JSON.stringify(x),before);assert.deepEqual(Object.keys(p).sort(),['cardKey','kind','revision','row']);}});
test('confirm whole four-card exception sequentially and retain confirmed rows in cap',()=>{const x=fixture(),rows=w(x).wymiany.filter(r=>r.receiverId==='P1');assert.equal(rows.length,4);for(const r of rows)confirm(x,r);assert.equal(plan(x,req(x,'confirm',rows[0].rowId)).kind,'noop');assert.equal(w(x).wersjaRozpiski,4);});
test('stale revision, wrong ID, wrong actor and unsupported automatic undo rejected',()=>{const x=fixture(),r=req(x);assert.throws(()=>plan(x,{...r,id:'old'}),/zmieniła/);assert.throws(()=>plan(x,r,{login:'other',rola:'czlonek'}),/własną/);assert.throws(()=>plan(x,r,{login:'tester',rola:'unknown'}),/uprawnień/);assert.throws(()=>plan(x,{...r,action:'revoke'}),/cofamy/);confirm(x,w(x).wymiany[0]);assert.throws(()=>plan(x,r),/zmieniła/);});
test('confirmed rows cannot be replaced or removed, member cannot edit',()=>{const x=fixture(),r=w(x).wymiany[0];confirm(x,r);for(const action of ['replace','remove'])assert.throws(()=>plan(x,req(x,action,r.rowId)),/niezmienna/);const other=w(x).wymiany[1];assert.throws(()=>plan(x,req(x,'remove',other.rowId),{login:other.od,rola:'czlonek'}),/administrator/);});
test('remove invalid pending row repairs plan; no confirmed flags or card changes',()=>{const x=fixture(),r=w(x).wymiany.find(r=>r.receiverId==='P1');x.event.posiadaneEvent[r.receiverId+'_'+r.deckId+'_'+r.karta]=true;assert.throws(()=>plan(x),/zmieniła/);const before=JSON.stringify(x),p=plan(x,req(x,'remove',r.rowId),dep);assert.equal(p.rows.length,w(x).wymiany.length-1);assert.equal(p.revision,1);assert.equal(JSON.stringify(x),before);});
test('replace pending row using same donor stable ID and validate full plan limits',()=>{const x=fixture(),r=w(x).wymiany.find(r=>r.receiverId==='P1');let chosen=null;for(const p of x.main.czlonkowie){if(p.id===r.receiverId||p.id===r.donorId)continue;try{chosen=plan(x,{...req(x,'replace',r.rowId),replacement:{receiverId:p.id,deckId:r.deckId,card:r.karta}});break;}catch{}}assert.ok(chosen);assert.equal(chosen.replacement.rowId,r.rowId);assert.equal(chosen.replacement.donorId,r.donorId);assert.notEqual(chosen.replacement.receiverId,r.receiverId);assert.throws(()=>plan(x,{...req(x,'replace',r.rowId),replacement:{receiverId:r.donorId,deckId:r.deckId,card:r.karta}}));assert.throws(()=>plan(x,{...req(x,'replace',r.rowId),replacement:{receiverId:r.receiverId,deckId:r.deckId,card:'unknown'}}));});
test('reject pending lost duplicate, externally owned recipient and vanished confirmed ownership',()=>{for(const edit of [x=>{const r=w(x).wymiany[0];x.event.duplikatyEvent[r.donorId+'_'+r.deckId+'_'+r.karta]=false},x=>{const r=w(x).wymiany[0];x.event.posiadaneEvent[r.receiverId+'_'+r.deckId+'_'+r.karta]=true},x=>{const r=w(x).wymiany[0],p=confirm(x,r);x.event.posiadaneEvent[p.cardKey]=false}]){const x=fixture();edit(x);assert.throws(()=>plan(x));}});
test('roster, circle, catalogue, epoch and season drift block confirmation; explicit close remains possible',()=>{for(const edit of [x=>x.main.czlonkowie[0].nazwa='NEW',x=>x.main.czlonkowie[0].kragEvent=2,x=>x.event.talieEvent[0].nazwa='NEW',x=>x.event.eventEpoch='next',x=>x.season.seasonId='S2']){const x=fixture();edit(x);assert.throws(()=>plan(x));assert.equal(plan(x,{...req(x,'close'),allowIncomplete:true}).kind,'close');}});
test('close requires administrator and explicit incomplete acknowledgement, keeps accurate counts',()=>{const x=fixture();assert.throws(()=>plan(x,req(x,'close')), /niepełnej/);assert.throws(()=>plan(x,{...req(x,'close'),allowIncomplete:true},{login:'TEST 1',rola:'czlonek'}),/administrator/);confirm(x,w(x).wymiany[0]);const p=plan(x,{...req(x,'close'),allowIncomplete:true});assert.equal(p.completed,1);assert.equal(p.round,w(x));});
test('restore rejects active or imported marked schema, legacy unchanged',()=>{const x=fixture();assert.throws(()=>guardEventRestore(w(x),null),/backupu/);assert.throws(()=>guardEventRestore(null,w(x)),/backupu/);assert.throws(()=>guardEventRestore(null,{algorytm:'event-v4'}));assert.doesNotThrow(()=>guardEventRestore({typWymiany:'event'},null));});
test('malformed status/row binding and unavailable source rejected',()=>{const x=fixture();assert.throws(()=>plan({...x,ready:false}));w(x).potwierdzone={other:true};assert.throws(()=>plan(x),/potwierdzenia/);const y=fixture();w(y).wymiany[0].od='wrong';assert.throws(()=>plan(y),/Tożsamość/);});

test('V1-style EVENT replacement list uses the actual lifecycle gate and preserves every legal alternative',()=>{
 const x=fixture(),r=w(x).wymiany.find(r=>r.receiverId==='P1');
 const args={round:w(x),row:r,members:x.main.czlonkowie,eventData:x.event,actor:dep,ready:true};
 const before=JSON.stringify(x),all=eventAlternatives({...args,limit:Infinity}),first=eventAlternatives({...args,limit:1});
 assert.ok(all.items.length>0);assert.deepEqual(first.items,all.items.slice(0,1));assert.equal(first.more,all.items.length>1);
 for(const a of all.items){const p=plan(x,{...req(x,'replace',r.rowId),replacement:a.replacement},dep);assert.equal(p.kind,'replace');assert.equal(p.replacement.donorId,r.donorId);assert.notDeepEqual(a.replacement,{receiverId:r.receiverId,deckId:r.deckId,card:r.karta});}
 const legal=[];for(const p of x.main.czlonkowie)for(const d of x.event.talieEvent)for(const c of d.karty){const replacement={receiverId:p.id,deckId:d.id,card:c.nazwa};if(p.id===r.receiverId&&d.id===r.deckId&&c.nazwa===r.karta)continue;try{plan(x,{...req(x,'replace',r.rowId),replacement},dep);legal.push(JSON.stringify(replacement));}catch{}}
 assert.deepEqual(all.items.map(a=>JSON.stringify(a.replacement)).sort(),legal.sort());
 assert.equal(JSON.stringify(x),before);
 assert.deepEqual(eventAlternatives({...args,ready:false}),{items:[],more:false});assert.deepEqual(eventAlternatives({...args,actor:{login:r.od,rola:'czlonek'}}),{items:[],more:false});
 confirm(x,r);assert.deepEqual(eventAlternatives({...args,round:w(x)}),{items:[],more:false});
});
test('EVENT alternative list rejects catalogue or epoch drift without editing the round',()=>{
 for(const drift of [x=>x.event.eventEpoch='other',x=>x.main.czlonkowie[0].kragEvent=2]){
  const x=fixture(),r=w(x).wymiany[0];drift(x);
  assert.deepEqual(eventAlternatives({round:w(x),row:r,members:x.main.czlonkowie,eventData:x.event,actor:admin,ready:true}),{items:[],more:false});
 }
});

test('EVENT alternatives ordered by validated complete round vector, labels match remaining projected ownership',()=>{
 for(const lastRound of [false,true]){
  const x=fixture(lastRound),r=w(x).wymiany.find(r=>r.receiverId==='P1');
  const a=eventAlternatives({round:w(x),row:r,members:x.main.czlonkowie,eventData:x.event,actor:dep,ready:true,limit:Infinity}).items;
  assert.ok(a.length);
  const vectors=a.map(alt=>plan(x,{...req(x,'replace',r.rowId),replacement:alt.replacement},dep).score.vector);
  for(let i=1;i<vectors.length;i++)assert.ok(compareEventScores(vectors[i-1],vectors[i])>=0);
  for(const alt of a){
   const {receiverId,deckId,card}=alt.replacement,t=x.event.talieEvent.find(t=>t.id===deckId);
   const projected={...x.event.posiadaneEvent};
   for(const other of w(x).wymiany.filter(o=>o.rowId!==r.rowId))projected[other.receiverId+'_'+other.deckId+'_'+other.karta]=true;
   const before=t.karty.filter(c=>projected[receiverId+'_'+deckId+'_'+c.nazwa]).length;
   assert.equal(alt.beforeDeck,before);assert.equal(alt.zamknieTalie,before+1===t.karty.length);
  }
 }
});

test('prepared replacement evaluator exactly matches fresh lifecycle on confirmed rows, stale old row, and both round types',()=>{
 for(const lastRound of [false,true]){
  const x=fixture(lastRound),r=w(x).wymiany.find(r=>r.receiverId==='P1');
  const other=w(x).wymiany.find(o=>o.rowId!==r.rowId);confirm(x,other);
  // A received card from a pack can invalidate only the edited row.
  x.event.posiadaneEvent[r.receiverId+'_'+r.deckId+'_'+r.karta]=true;
  const request=req(x,'replace',r.rowId),before=JSON.stringify(x),evaluate=prepareEventReplacementEvaluator({...x,request,actor:dep});
  let legal=0;
  for(const p of x.main.czlonkowie)for(const t of x.event.talieEvent)for(const c of t.karty){
   const replacement={receiverId:p.id,deckId:t.id,card:c.nazwa};
   let reference;try{reference=plan(x,{...request,replacement},dep);}catch{assert.throws(()=>evaluate(replacement));continue;}
   assert.deepEqual(evaluate(replacement),reference);legal++;
  }
  assert.ok(legal>0);assert.equal(JSON.stringify(x),before);
 }
});
