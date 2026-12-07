import test from 'node:test';
import assert from 'node:assert/strict';
import {demoDay} from '../src/seasonRecorderPreview.mjs';
import {decodeSnapshot,recordBytes} from '../src/seasonRecorder.mjs';
import {buildCommittedRecord,integrateCommittedEvent,auditIntegration} from '../src/seasonRecorderIntegrationLab.mjs';
const seasonId='demo-2026-01',seasonStart=Date.UTC(2026,0,1),now=Date.UTC(2026,0,31,23);
const [scan,pub,close]=demoDay(0);
const copy=x=>JSON.parse(JSON.stringify(x));
const receipt=r=>({status:'committed',category:'ordinary',event:{seasonId:r.seasonId,eventId:r.eventId,phase:r.phase,at:r.at,...(r.kind?{kind:r.kind}:{})},payload:r.phase==='published'?{before:decodeSnapshot(r.snapshot),plans:r.plans,selected:r.selected,algorithmVersion:r.algorithmVersion,scope:r.scope,settings:r.settings,committedRows:r.plans[r.selected]}:r.phase==='scan'?{after:decodeSnapshot(r.snapshot)}:{finalRows:r.rows,confirmedSenders:r.confirmedSenders}});
function store(patch={},fault=null){
 let control={seasonId,seasonStart,archiveSeasonId:seasonId,enabled:true,usedBytes:0,...patch},records=new Map(),calls=0;
 return {calls:()=>calls,records:()=>[...records.values()],control:()=>copy(control),transact:async fn=>{
  calls++;if(fault)throw Object.assign(Error('offline'),{code:fault});
  const next=new Map(records);let used=control.usedBytes;
  const result=await fn({readControl:async()=>copy(control),readRecord:async id=>next.get(id)??null,createRecord:(id,r)=>next.set(id,copy(r)),setUsedBytes:n=>{used=n;}});
  records=next;control={...control,usedBytes:used};return result;
 }};
}
const run=(s,r)=>integrateCommittedEvent({receipt:r,store:s,now});
const journal=rs=>rs.map((r,i)=>({...receipt(r).event,sequence:i+1}));
const audit=(rs,j,extra={})=>auditIntegration({seasonId,seasonStart,now,journal:j,headSequence:j.length,sourceComplete:true,records:rs,...extra});
test('preview, failed, cancelled-before-commit and noop never invoke recorder',async()=>{
 const s=store();for(const status of ['preview','failed','aborted','noop','unknown']){
  const r=await run(s,{...receipt(pub),status});assert.equal(r.recordStatus,'not-attempted');assert.equal(r.domainStatus,status);
 }assert.equal(s.calls(),0);
});
test('committed event mode excluded; no recorder write',async()=>{
 const s=store(),r=await run(s,{...receipt(pub),category:'event'});assert.equal(r.recordStatus,'out-of-scope');assert.equal(s.calls(),0);
});
test('publication binds actual selected committed rows and exact pre-state',()=>{
 assert.deepEqual(buildCommittedRecord(receipt(pub)),pub);
 const r=receipt(pub);r.payload.committedRows=[];assert.throws(()=>buildCommittedRecord(r));
});
test('scan uses committed after-state and closure keeps sender declarations',()=>{
 assert.deepEqual(buildCommittedRecord(receipt(scan)),scan);assert.deepEqual(buildCommittedRecord(receipt(close)),close);
});
test('no fabricated alternative plan: only actual selected plan may be present',()=>{
 const r=receipt(pub);r.payload.plans={v4:r.payload.plans.v4};
 assert.deepEqual(Object.keys(buildCommittedRecord(r).plans),['v4']);
});
test('committed receipt invalid payload is a gap and does not change domain success',async()=>{
 const s=store(),r=receipt(pub);r.payload.before={};const out=await run(s,r);
 assert.equal(out.domainStatus,'committed');assert.equal(out.recordStatus,'invalid');assert.equal(out.needsReview,true);assert.equal(s.calls(),0);
});
test('successful commits, stable retries and ledger count once',async()=>{
 const s=store();for(const r of [scan,pub,close]){assert.equal((await run(s,receipt(r))).recordStatus,'created');assert.equal((await run(s,receipt(r))).recordStatus,'duplicate');}
 assert.equal(s.records().length,3);assert.equal(s.control().usedBytes,[scan,pub,close].reduce((n,r)=>n+recordBytes(r),0));
});
test('same id changed receipt does not overwrite',async()=>{
 const s=store(),r=receipt(pub);await run(s,r);const changed=copy(r);changed.payload.algorithmVersion='another';
 const out=await run(s,changed);assert.equal(out.recordStatus,'conflict');assert.equal(out.needsReview,true);assert.deepEqual(s.records(),[pub]);
});
test('recorder disabled, limit, rollover and unavailable control never fail main commit',async()=>{
 for(const [patch,status] of [[{enabled:false},'disabled'],[{usedBytes:10*1024*1024},'limit'],[{archiveSeasonId:'old'},'archive-required'],[{seasonId:'new'},'stale-season'],[{usedBytes:null},'control-unavailable']]){
  const s=store(patch),r=await run(s,receipt(pub));assert.equal(r.domainStatus,'committed');assert.equal(r.recordStatus,status);assert.equal(r.needsReview,true);assert.equal(s.records().length,0);
 }
});
test('offline attempts bounded; domain success remains; same original receipt can be retried',async()=>{
 const s=store({},'unavailable'),r=await run(s,receipt(pub));assert.equal(r.domainStatus,'committed');assert.equal(r.recordStatus,'pending');assert.equal(s.calls(),3);
 assert.equal((await run(store(),receipt(pub))).recordStatus,'created');
});
test('unsupported committed cancellation is visible and never classified as closure',async()=>{
 const s=store(),r=receipt(pub);r.event={...r.event,phase:'cancelled'};const out=await run(s,r);
 assert.equal(out.recordStatus,'unsupported');assert.equal(out.needsReview,true);assert.equal(s.calls(),0);
});
test('no exchanges in final days: real journal complete, no artificial daily gaps',()=>{
 const rs=[scan,pub,close],a=audit(rs,journal(rs));assert.equal(a.coverage,'complete');assert.equal(a.observedRounds,1);assert.equal(a.usableForPriority,true);assert.deepEqual(a.gaps,[]);
});
test('empty season or days without exchanges are neutral, not missing publications',()=>{
 const a=audit([],[]);assert.equal(a.coverage,'complete');assert.equal(a.usableForPriority,false);assert.deepEqual(a.gaps,[]);
 const b=audit([scan],journal([scan]));assert.equal(b.coverage,'complete');assert.equal(b.usableForPriority,false);
});
test('unproven journal never becomes actionable even if records match',()=>{
 const rs=[pub,close];const a=audit(rs,journal(rs),{sourceComplete:false});assert.equal(a.coverage,'incomplete');assert.deepEqual(a.observed,[]);assert.equal(a.usableForPriority,false);
});
test('missing publication, closure or scan makes history neutral',()=>{
 const rs=[scan,pub,close];for(const absent of rs){const a=audit(rs.filter(r=>r!==absent),journal(rs));assert.equal(a.coverage,'incomplete');assert.equal(a.usableForPriority,false);assert.ok(a.gaps.some(g=>g.reason==='missing-record'));}
});
test('truncated journal cannot pass independent head sequence',()=>{
 const rs=[pub,close],a=audit([pub],journal([pub]),{headSequence:2});assert.equal(a.coverage,'incomplete');assert.ok(a.gaps.some(g=>g.reason==='journal-sequence'));
});
test('sequence reuse, duplicate event, missing sequence, foreign journal blocked',()=>{
 const j=journal([pub,close]);
 for(const entries of [[j[0],{...j[1],sequence:1}],[j[0],{...j[0],sequence:2}],[j[0],{...j[1],sequence:3}],[j[0],{...j[1],seasonId:'other'}]]){
  assert.equal(audit([pub,close],entries).usableForPriority,false);
 }
});
test('unexpected record or mismatched journal timestamps cannot affect priorities',()=>{
 assert.equal(audit([pub,close,scan],journal([pub,close])).coverage,'incomplete');
 const j=journal([pub,close]);j[1].at=Date.parse(close.at)+1;
 assert.equal(audit([pub,close],j).coverage,'incomplete');
});
test('out-of-order lifecycle or closure after cancellation fails closed',()=>{
 const cancelled={...journal([close])[0],phase:'cancelled',sequence:2};
 for(const j of [journal([close,pub]),[journal([pub])[0],cancelled,{...journal([close])[0],sequence:3}]]){
  assert.equal(audit([pub,close],j).usableForPriority,false);
 }
});
test('old seasons never influence current audit; open round not yet counted',()=>{
 const old={...pub,seasonId:'old'};const a=audit([pub,old],journal([pub]));
 assert.equal(a.coverage,'complete');assert.equal(a.usableForPriority,false);assert.deepEqual(a.observed,[]);
});
test('edited plan or conflicting recorder record suppresses history',()=>{
 const edited=buildCommittedRecord({...receipt(close),payload:{finalRows:[],confirmedSenders:[]}});
 assert.equal(audit([pub,edited],journal([pub,close])).usableForPriority,false);
 const conflict=buildCommittedRecord({...receipt(pub),payload:{...receipt(pub).payload,algorithmVersion:'different'}});
 assert.equal(audit([pub,conflict,close],journal([pub,close])).usableForPriority,false);
});
test('season reset with missing old closure stays neutral; cannot relabel event as new season',async()=>{
 const old=audit([pub],journal([pub,close]));assert.equal(old.coverage,'incomplete');
 const s=store({seasonId:'new',archiveSeasonId:seasonId});assert.equal((await run(s,receipt(close))).recordStatus,'stale-season');
});
