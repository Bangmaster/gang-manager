import test from 'node:test';
import assert from 'node:assert/strict';
import {demoDay} from '../src/seasonRecorderPreview.mjs';
import {decodeSnapshot,recordBytes} from '../src/seasonRecorder.mjs';
import {validateRecord} from '../src/seasonRecorderSafety.mjs';
import {buildCommittedRecord} from '../src/seasonRecorderIntegrationLab.mjs';
import {capturePublicationContext,prepareComparisonChoice,buildComparisonReceipt,buildClassicReceipt,recordPublication,explainPublication} from '../src/seasonRecorderPublicationLab.mjs';
const base=demoDay(0)[1],seasonId=base.seasonId,seasonStart=Date.UTC(2026,0,1),signalAt=seasonStart+3600000,at=Date.parse(base.at),now=at+1;
const copy=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 const data=decodeSnapshot(base.snapshot),signal={engagement:Object.fromEntries(data.czlonkowie.map(p=>[String(p.id),.5])),coverage:0,observations:0};
 const context=capturePublicationContext({seasonId,seasonStart,data,kind:base.kind,signal,signalAt,algorithmVersion:'lab-fixture-v1-v4',comparisonId:'comparison-1'});
 const completed={comparisonId:'comparison-1',status:'done',result:{phase:'final',v1:{valid:true},v4:{valid:true},rows1:copy(base.plans.v1),rows4:copy(base.plans.v4)}};
 const choice=prepareComparisonChoice(context,completed,'v4');
 const commit={status:'committed',category:'ordinary',seasonId,seasonStart,roundId:'actual-round',at,before:copy(data),signal:copy(signal),signalAt,exchange:{idRozpiski:'actual-round',data:new Date(at).toISOString(),typWymiany:base.kind,algorytm:'v4',wymiany:copy(base.plans.v4)}};
 return {data,signal,context,completed,choice,commit};
}
function store(){let usedBytes=0,calls=0,records=new Map();return {calls:()=>calls,records:()=>[...records.values()],bytes:()=>usedBytes,transact:async fn=>{calls++;return fn({readControl:async()=>({seasonId,seasonStart,archiveSeasonId:seasonId,enabled:true,usedBytes}),readRecord:async id=>records.get(id)??null,createRecord:(id,r)=>records.set(id,copy(r)),setUsedBytes:n=>{usedBytes=n;}});}};}
const record=x=>buildCommittedRecord(buildComparisonReceipt(x.choice,x.commit));
test('both actual final plans, selected rows, scope and stable committed ID preserved',()=>{
 const x=fixture(),r=record(x);assert.deepEqual(r.plans,base.plans);assert.equal(r.selected,'v4');assert.equal(r.eventId,'actual-round');assert.deepEqual(r.scope,base.scope);assert.deepEqual(r.snapshot,base.snapshot);assert.equal(r.settings.choiceReason,null);assert.deepEqual(validateRecord(r),r);
});
test('capture and choice do not mutate inputs; copies survive UI changes',()=>{
 const x=fixture();x.data.czlonkowie[0].nazwa='changed';x.completed.result.rows4[0].karta='changed';assert.deepEqual(record(x).plans,base.plans);
});
test('preview, timeout, partial candidate, invalid flags and missing alternative rejected',()=>{
 const x=fixture();for(const c of [{...x.completed,status:'timeout'},{...x.completed,status:'cancelled'},{...x.completed,result:{...x.completed.result,phase:'candidate'}},{...x.completed,result:{...x.completed.result,v1:{valid:false}}},{...x.completed,result:{...x.completed.result,rows1:null}}])assert.throws(()=>prepareComparisonChoice(x.context,c,'v4'));
});
test('illegal unselected alternative is rejected, not silently saved',()=>{
 const x=fixture();x.completed.result.rows1[0].do=x.completed.result.rows1[0].od;assert.throws(()=>prepareComparisonChoice(x.context,x.completed,'v4'));
});
test('empty unselected computed alternative is retained, empty selected plan rejected',()=>{
 const x=fixture();x.completed.result.rows1=[];assert.deepEqual(prepareComparisonChoice(x.context,x.completed,'v4').plans.v1,[]);assert.throws(()=>prepareComparisonChoice(x.context,x.completed,'v1'));
});
test('committed season, ID, timestamp, kind, algorithm and actual rows must match',()=>{
 const x=fixture();for(const patch of [{seasonId:'other'},{seasonStart:seasonStart+1},{roundId:'different'},{at:signalAt-1},{exchange:{...x.commit.exchange,typWymiany:'diamentowe'}},{exchange:{...x.commit.exchange,algorytm:'v1'}},{exchange:{...x.commit.exchange,wymiany:[]}},{exchange:{...x.commit.exchange,data:new Date(at+1).toISOString()}}])assert.throws(()=>buildComparisonReceipt(x.choice,{...x.commit,...patch}));
});
test('collection change, reordered decks, and existing active round block recording',()=>{
 const x=fixture();for(const mutate of [d=>{d.posiadane.p1_t0_Karta= true;d.czlonkowie[0].krag=2;},d=>d.talie.reverse(),d=>{d.aktywnaWymiana={idRozpiski:'old'};}]){const before=copy(x.commit.before);mutate(before);assert.throws(()=>buildComparisonReceipt(x.choice,{...x.commit,before}));}
});
test('signal and signal time must match actual transaction',()=>{
 const x=fixture();assert.throws(()=>buildComparisonReceipt(x.choice,{...x.commit,signalAt:signalAt+1}));const signal=copy(x.signal);signal.engagement.p0=.9;assert.throws(()=>buildComparisonReceipt(x.choice,{...x.commit,signal}));
});
test('tampered derived scope or settings cannot become recorded truth',()=>{
 const x=fixture();const c=copy(x.choice);c.scope.maxReceive=1;assert.throws(()=>buildComparisonReceipt(c,x.commit));const d=copy(x.choice);d.settings.sprawiedliwe=true;assert.throws(()=>buildComparisonReceipt(d,x.commit));
});
test('explicit reason is optional, validated and retained; no inferred human motive',()=>{
 const x=fixture();assert.equal(explainPublication(record(x)).manualReason,null);
 x.choice=prepareComparisonChoice(x.context,x.completed,'v4','ammo');const r=record(x);assert.equal(explainPublication(r).manualReason,'ammo');assert.throws(()=>prepareComparisonChoice(x.context,x.completed,'v4','made-up'));
 assert.throws(()=>validateRecord({...r,settings:{...r.settings,choiceReason:'made-up'}}));
});
test('report derives actual AMMO, decks, thresholds and recipients from each saved plan',()=>{
 const x=fixture();x.completed.result.rows1=[];x.choice=prepareComparisonChoice(x.context,x.completed,'v4');
 const report=explainPublication(record(x));assert.deepEqual(report.available,['v1','v4']);assert.equal(report.plans.v1.metrics.sends,0);assert.equal(report.plans.v4.metrics.sends,1);assert.equal(report.plans.v4.recipients[0].name,base.plans.v4[0].do);assert.equal(report.alternatives[0].deltaAmmo,report.plans.v4.metrics.ammo);assert.equal(report.optimality,'not-proven');assert.equal(report.ammoBestAmongRecorded,true);
});
test('report cannot claim global optimum or a winner against absent plan',()=>{
 const x=fixture(),c={...x.commit,exchange:{...x.commit.exchange,algorytm:'v1'}};
 const r=buildCommittedRecord(buildClassicReceipt(c,{algorithmVersion:'classic-v1'})),a=explainPublication(r);
 assert.deepEqual(Object.keys(r.plans),['v1']);assert.equal(r.scope,null);assert.equal(r.eligible,null);assert.equal(a.ammoBestAmongRecorded,null);assert.deepEqual(a.alternatives,[]);
});
test('classic V3 and targeted V1 retain selected actual plan without inferred scope',()=>{
 const x=fixture();for(const selected of ['v3','targetedV1']){const c={...x.commit,exchange:{...x.commit.exchange,algorytm:selected}};const r=buildCommittedRecord(buildClassicReceipt(c,{algorithmVersion:'classic'}));assert.deepEqual(Object.keys(r.plans),[selected]);assert.equal(r.scope,null);}
});
test('classic unknown rewards explicitly incomplete; no AMMO ranking',()=>{
 const x=fixture(),before=copy(x.data);before.czlonkowie[1].krag=8;
 const r=buildCommittedRecord(buildClassicReceipt({...x.commit,before,exchange:{...x.commit.exchange,algorytm:'v1'}},{algorithmVersion:'classic'}));const a=explainPublication(r);assert.equal(a.incompleteRewards,true);assert.equal(a.ammoBestAmongRecorded,null);
});
test('preview and unsuccessful publication never invoke store; event excluded',async()=>{
 const x=fixture(),s=store();for(const status of ['preview','failed','aborted','unknown'])assert.equal((await recordPublication({choice:x.choice,commit:{...x.commit,status},store:s,now})).recordStatus,'not-attempted');
 assert.equal((await recordPublication({choice:x.choice,commit:{...x.commit,category:'event'},store:s,now})).recordStatus,'out-of-scope');assert.equal(s.calls(),0);
});
test('committed valid publication persists once, repeat does not change usage',async()=>{
 const x=fixture(),s=store(),args={choice:x.choice,commit:x.commit,store:s,now};assert.equal((await recordPublication(args)).recordStatus,'created');assert.equal((await recordPublication(args)).recordStatus,'duplicate');assert.equal(s.records().length,1);assert.equal(s.bytes(),recordBytes(s.records()[0]));
});
test('committed publication with bad evidence remains domain success, recorder gap',async()=>{
 const x=fixture(),s=store(),out=await recordPublication({choice:x.choice,commit:{...x.commit,roundId:'bad'},store:s,now});assert.equal(out.domainStatus,'committed');assert.equal(out.recordStatus,'invalid');assert.equal(out.needsReview,true);assert.equal(s.calls(),0);
});
test('recorder storage failure does not invalidate committed domain publication',async()=>{
 const x=fixture(),out=await recordPublication({choice:x.choice,commit:x.commit,store:{transact:async()=>{throw Object.assign(Error('offline'),{code:'unavailable'});}},now});assert.equal(out.domainStatus,'committed');assert.equal(out.recordStatus,'pending');assert.equal(out.attempts,3);
});

test('stale comparison generation cannot be attached to a different context',()=>{
 const x=fixture();assert.throws(()=>prepareComparisonChoice(x.context,{...x.completed,comparisonId:'older'},'v4'));
 assert.throws(()=>prepareComparisonChoice({...x.context,comparisonId:'newer'},x.completed,'v4'));
});
test('factual report records nonzero deck and threshold AMMO and never invents reason',()=>{
 const x=fixture(),data=copy(x.data),receiver=data.czlonkowie[1],deck=data.talie[0];
 for(const c of deck.karty.slice(1))data.posiadane[receiver.id+'_'+deck.id+'_'+c.nazwa]=true;
 // 19 owned cards: 8 in deck 1, all 9 in deck 2, 2 in deck 3.
 for(const c of data.talie[1].karty)data.posiadane[receiver.id+'_'+data.talie[1].id+'_'+c.nazwa]=true;
 for(const c of data.talie[2].karty.slice(0,2))data.posiadane[receiver.id+'_'+data.talie[2].id+'_'+c.nazwa]=true;
 const context=capturePublicationContext({seasonId,seasonStart,data,kind:base.kind,signal:x.signal,signalAt,algorithmVersion:'lab-fixture-v1-v4',comparisonId:'reward-case'});
 const completed={...x.completed,comparisonId:'reward-case',result:{...x.completed.result,rows1:[]}};
 const choice=prepareComparisonChoice(context,completed,'v4');
 const r=buildCommittedRecord(buildComparisonReceipt(choice,{...x.commit,before:data}));
 const a=explainPublication(r),p=a.plans.v4;
 assert.equal(p.metrics.ammo_decks,500);assert.equal(p.metrics.ammo_thresholds,100);assert.equal(p.metrics.ammo,600);assert.equal(a.alternatives[0].deltaAmmo,600);assert.equal(a.manualReason,null);assert.equal(p.recipients[0].closedDecks.length,1);assert.deepEqual(p.recipients[0].thresholds,[{n:20,ammo:100}]);
 const other=prepareComparisonChoice(context,{...completed,result:{...completed.result,rows1:completed.result.rows4,rows4:[]}},'v1');
 const otherRecord=buildCommittedRecord(buildComparisonReceipt(other,{...x.commit,before:data,exchange:{...x.commit.exchange,algorytm:'v1'}}));
 assert.equal(explainPublication(otherRecord).ammoBestAmongRecorded,true);
});
