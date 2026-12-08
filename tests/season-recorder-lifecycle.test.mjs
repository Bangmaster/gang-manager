import test from 'node:test';
import assert from 'node:assert/strict';
import {createLifecycleLab,LAB_OUTBOX_COUNT,LAB_OUTBOX_BYTES,LAB_META_BYTES} from '../src/seasonRecorderLifecycleLab.mjs';
import {lifecycleFixture,runLifecycleScenario,START,SEASON,NEXT} from '../src/seasonRecorderLifecycleDemo.mjs';
import {buildCancelRecord,recordBytes} from '../src/seasonRecorder.mjs';
import {auditIntegration} from '../src/seasonRecorderIntegrationLab.mjs';
import {validateRecord,buildSeasonExport,verifySeasonExport,STOP_BYTES} from '../src/seasonRecorderSafety.mjs';
const f=lifecycleFixture();
const fresh=()=>createLifecycleLab({seasonId:SEASON,seasonStart:START,data:f.data});
const send=(l,type,opId,at=f.at,extra={})=>l.dispatch({type,opId,at,expectedRevision:l.checkpoint().revision,...extra});
const publish=(l,fault='none')=>send(l,'publish','pub',f.at,{receipt:f.publication(),fault});
test('normal flow captures post-import state, publication, close and declarations',async()=>{
 const {lab}=await runLifecycleScenario('normal'),s=lab.checkpoint(),v=lab.inspect();
 assert.equal(v.audit.coverage,'complete');assert.equal(v.audit.observedRounds,1);assert.equal(v.audit.usableForPriority,true);assert.equal(v.headSequence,3);assert.equal(v.recordCount,3);
 assert.deepEqual(s.records.map(r=>r.phase),['scan','published','closed']);assert.deepEqual(s.records[0].snapshot,s.records[1].snapshot);
 assert.deepEqual(s.records[2].confirmedSenders,[f.row.od]);assert.equal(s.records[2].confirmationEvidence,'sender-declaration-only');
 assert.equal(v.recordBytes,s.records.reduce((n,r)=>n+recordBytes(r),0));
});
test('cancelled round is complete but neutral, preserved in export; no fake opportunities',async()=>{
 const {lab}=await runLifecycleScenario('cancel'),s=lab.checkpoint(),v=lab.inspect(),r=s.records[1];
 assert.equal(r.phase,'cancelled');assert.deepEqual(validateRecord(r),r);assert.equal(v.audit.coverage,'complete');assert.equal(v.audit.usableForPriority,false);assert.equal(v.audit.observedRounds,0);
 const inventory={archiveSeasonId:SEASON,activeSeasonId:NEXT,usedBytes:v.recordBytes,records:s.records,exportedAt:Date.UTC(2026,1,1)};
 assert.equal(verifySeasonExport(JSON.stringify(buildSeasonExport(inventory)),inventory).recordCount,2);
 assert.throws(()=>buildCancelRecord({seasonId:SEASON,roundId:'x',at:f.at,kind:'złote',finalRows:[f.row],confirmedSenders:[f.row.od]}));
});
test('confirmed cancellation rejected, even after revocation; no change in domain or recorder',async()=>{
 const {lab,blocked}=await runLifecycleScenario('confirmed');assert.equal(blocked.domainStatus,'rejected');assert.equal(lab.inspect().recordCount,1);assert.equal(lab.inspect().active.confirmed.length,1);
 await send(lab,'confirm','undo',f.at+3000,{roundId:'r0',sender:f.row.od,value:false});const before=lab.checkpoint();const r=await send(lab,'cancel','try',f.at+4000);assert.equal(r.domainStatus,'rejected');assert.deepEqual(lab.checkpoint(),before);
});
test('replaced round closes before next publication, failed replacement is atomic',async()=>{
 const l=fresh();await publish(l);const before=l.checkpoint();const bad=await send(l,'replace','bad',f.at+1000,{receipt:f.publication('r0',f.at+1000)});assert.equal(bad.domainStatus,'rejected');assert.deepEqual(l.checkpoint(),before);
 const r=await send(l,'replace','good',f.at+1000,{receipt:f.publication('r1',f.at+1000)});assert.equal(r.domainStatus,'committed');assert.deepEqual(l.inspect().journal.map(e=>e.phase),['published','closed','published']);assert.equal(l.inspect().active.roundId,'r1');assert.equal(l.inspect().audit.observedRounds,1);
});
test('edits retain unchanged declarations, clear changed ones, and suppress priority even if reverted',async()=>{
 const l=fresh();await publish(l);await send(l,'confirm','c',f.at+1000,{roundId:'r0',sender:f.row.od,value:true});
 await send(l,'edit','e',f.at+2000,{roundId:'r0',rows:[]});assert.deepEqual(l.inspect().active.confirmed,[]);
 await send(l,'edit','e2',f.at+3000,{roundId:'r0',rows:[f.row]});await send(l,'close','end',f.at+4000);assert.equal(l.inspect().audit.coverage,'incomplete');assert.equal(l.inspect().audit.usableForPriority,false);assert.ok(l.inspect().audit.gaps.some(g=>g.reason==='edited-round'));
});
test('preview, no-op scan, failed operation and EVENT-only do not create events or recorder writes',async()=>{
 const l=fresh();for(const type of ['preview','noop','failed'])assert.equal((await send(l,type,type)).domainStatus,'not-committed');
 assert.equal((await send(l,'scan','same',f.at,{receipt:f.scanReceipt(f.data,f.at)})).domainStatus,'not-committed');
 await publish(l,'offline');const before=l.inspect();await send(l,'event','event',f.at+1000);assert.equal(l.inspect().recordCount,0);assert.equal(l.inspect().outboxCount,before.outboxCount);assert.equal(l.inspect().headSequence,1);
});
test('independent commit CAS rejects concurrent operation, stable op ID reconciles without replay',async()=>{
 const l=fresh(),a={type:'publish',opId:'a',expectedRevision:0,at:f.at,receipt:f.publication()},b={...a,opId:'b'};
 const rs=await Promise.all([l.dispatch(a),l.dispatch(b)]);assert.deepEqual(rs.map(x=>x.domainStatus),['committed','rejected']);assert.equal(l.inspect().recordCount,1);
 const repeated=await l.dispatch({...a,receipt:f.publication('different')});assert.equal(repeated.domainStatus,'reconcile-required');assert.deepEqual(l.reconcile('a'),{status:'committed',revision:1});assert.equal(l.inspect().recordCount,1);
});
test('offline outbox survives simulated restart and bounded recovery without changing domain revision',async()=>{
 const {lab}=await runLifecycleScenario('offline');const before=lab.inspect();assert.equal(before.recordCount,0);assert.equal(before.outboxCount,1);assert.equal(before.audit.coverage,'incomplete');
 await lab.restart();const r=await lab.recover();assert.equal(r.flushed[0].status,'created');assert.equal(lab.inspect().recordCount,1);assert.equal(lab.inspect().outboxCount,0);assert.equal(lab.inspect().audit.coverage,'complete');assert.equal(lab.inspect().revision,before.revision);
});
test('lost recorder ack is reconciled as duplicate, ledger never double counted',async()=>{
 const {lab}=await runLifecycleScenario('ack'),before=lab.inspect();assert.equal(before.recordCount,1);assert.equal(before.outboxCount,1);await lab.restart();const r=await lab.recover();assert.equal(r.flushed[0].status,'duplicate');assert.equal(lab.inspect().recordBytes,before.recordBytes);assert.equal(lab.inspect().recordCount,1);assert.equal(lab.inspect().outboxCount,0);
});
test('lost domain ack requires reconciliation, then exact queued record is recovered',async()=>{
 const {lab}=await runLifecycleScenario('unknown');assert.equal(lab.inspect().lastResult.domainStatus,'unknown');assert.equal(lab.reconcile('demo-1').status,'committed');assert.equal(lab.inspect().outboxCount,1);await lab.restart();await lab.recover();assert.equal(lab.inspect().recordCount,1);
});
test('pre-commit failure creates nothing; post-domain capture and journal gaps remain neutral',async()=>{
 const l=fresh();assert.equal((await publish(l,'before-domain')).domainStatus,'not-committed');assert.equal(l.inspect().headSequence,0);assert.equal(l.inspect().active,null);
 for(const mode of ['crash','journal']){const {lab}=await runLifecycleScenario(mode);await lab.restart();await lab.recover();const v=lab.inspect();assert.ok(v.active);assert.equal(v.recordCount,0);assert.equal(v.outboxCount,0);assert.equal(v.audit.coverage,'incomplete');assert.equal(v.audit.usableForPriority,false);}
});
test('permission and disabled do not fail publication; bounded pending stays visible',async()=>{
 for(const mode of ['permission','disabled']){const {lab}=await runLifecycleScenario(mode);const v=lab.inspect();assert.equal(v.lastResult.domainStatus,'committed');assert.equal(v.recordCount,0);assert.equal(v.outboxCount,1);assert.equal(v.audit.coverage,'incomplete');assert.equal(v.lastResult.flushed[0].status,mode==='permission'?'failed':'disabled');}
});
test('rollover closes domain round but freezes old recorder, independent old audit detects gap',async()=>{
 const {lab}=await runLifecycleScenario('rollover'),v=lab.inspect(),before=lab.checkpoint();assert.equal(v.seasonId,NEXT);assert.equal(v.archiveSeasonId,SEASON);assert.equal(v.active,null);assert.equal(v.recordCount,1);assert.equal(v.outboxCount,2);assert.equal(v.audit.coverage,'incomplete');assert.equal(v.audit.usableForPriority,false);
 assert.equal(lab.auditFrozen(SEASON).coverage,'incomplete');assert.equal(lab.auditFrozen(SEASON).usableForPriority,false);
 const r=await lab.recover();assert.equal(r.flushed[0].status,'archive-required');assert.deepEqual(lab.checkpoint().records,before.records);assert.equal(lab.inspect().recordBytes,before.control.usedBytes);
});
test('bounded queue overflow preserves domain operations, missing records neutral, max 3 per recovery',async()=>{
 const l=fresh();for(let i=0;i<LAB_OUTBOX_COUNT+2;i++){const data=JSON.parse(JSON.stringify(f.data));data.posiadane['p2_t1_Karta 2']=i%2===0;const at=f.at+i;const r=await send(l,'scan','s'+i,at,{receipt:f.scanReceipt(data,at,SEASON,'s'+i),fault:'offline'});assert.equal(r.domainStatus,'committed');}
 const v=l.inspect();assert.equal(v.headSequence,LAB_OUTBOX_COUNT+2);assert.ok(v.outboxCount<=LAB_OUTBOX_COUNT);assert.ok(v.outboxBytes<=LAB_OUTBOX_BYTES);assert.ok(v.metadataBytes<=LAB_META_BYTES);assert.ok(v.totalBytes<=STOP_BYTES);assert.equal(v.audit.coverage,'incomplete');const r=await l.recover();assert.equal(r.flushed.length,3);assert.equal(l.inspect().recordCount,3);assert.equal(l.inspect().audit.usableForPriority,false);
});
test('journal mismatch and capture gap cannot be masked by later successful closed round',async()=>{
 const l=fresh();await publish(l,'capture-unavailable');await send(l,'close','close',f.at+1000);assert.equal(l.inspect().recordCount,1);assert.equal(l.inspect().audit.coverage,'incomplete');assert.equal(l.inspect().audit.observedRounds,0);
});

test('cancelled round does not poison valid closed history; missing, altered or double terminal fails closed',async()=>{
 const l=fresh();await publish(l);await send(l,'cancel','cancel',f.at+1000);await send(l,'publish','pub2',f.at+2000,{receipt:f.publication('r2',f.at+2000)});await send(l,'close','close2',f.at+3000);
 const s=l.checkpoint(),v=l.inspect(),args={seasonId:SEASON,seasonStart:START,now:s.lastAt,journal:s.journal,headSequence:s.headSequence,sourceComplete:true,records:s.records};
 assert.equal(v.audit.coverage,'complete');assert.equal(v.audit.observedRounds,1);assert.equal(v.audit.observed[0].roundId,'r2');
 const cancel=s.records.find(r=>r.phase==='cancelled');
 assert.equal(auditIntegration({...args,records:s.records.filter(r=>r!==cancel)}).usableForPriority,false);
 assert.equal(auditIntegration({...args,records:s.records.map(r=>r===cancel?{...r,confirmedSenders:[f.row.od]}:r)}).usableForPriority,false);
 const close=s.records.find(r=>r.phase==='closed');
 assert.equal(auditIntegration({...args,journal:[...args.journal,{seasonId:SEASON,eventId:'r0',phase:'closed',kind:'złote',at:Date.parse(close.at),sequence:5}],headSequence:5}).usableForPriority,false);
 assert.equal(auditIntegration({...args,journal:[{...args.journal[0],at:f.at+2000},...args.journal.slice(1)]}).usableForPriority,false);
});
test('new ordinary commits do not automatically retry older denied outbox entries',async()=>{
 const l=fresh();await publish(l,'permission');const r=await send(l,'close','close',f.at+1000);
 assert.equal(r.flushed.length,1);assert.equal(r.flushed[0].status,'created');assert.equal(l.inspect().outboxCount,1);assert.equal(l.inspect().audit.coverage,'incomplete');
 await l.recover();assert.equal(l.inspect().audit.coverage,'complete');
});
test('journal must not contain concurrent ordinary rounds or nonmonotonic events',async()=>{
 const {lab}=await runLifecycleScenario('replace'),s=lab.checkpoint(),args={seasonId:SEASON,seasonStart:START,now:s.lastAt,journal:s.journal,headSequence:s.headSequence,sourceComplete:true,records:s.records};
 const overlapping=[s.journal[0],{...s.journal[2],sequence:2},{...s.journal[1],sequence:3}];
 assert.ok(auditIntegration({...args,journal:overlapping}).gaps.some(g=>g.reason==='overlapping-rounds'));
});
test('rollover after closed round preserves old complete evidence, never makes it active history',async()=>{
 const {lab}=await runLifecycleScenario('normal'),before=lab.inspect();await send(lab,'rollover','roll',Date.UTC(2026,1,1),{newSeasonId:NEXT});const v=lab.inspect();
 assert.equal(v.audit.coverage,'complete');assert.equal(v.audit.usableForPriority,false);assert.equal(v.headSequence,0);assert.equal(v.recordBytes,before.recordBytes);assert.equal(lab.auditFrozen(SEASON).coverage,'complete');assert.equal(lab.auditFrozen(SEASON).usableForPriority,false);
});

// Monthly mixed trace: no inferred daily expectation; three days deliberately have no events.
test('28 active days, four cancellations, two recoveries and three quiet days fit LIGHT MODE',async()=>{
 const l=fresh();let peak=0;const day=86400000;
 for(let i=0;i<28;i++){
  const data=JSON.parse(JSON.stringify(f.data));data.posiadane['p2_t1_Karta 2']=i%2===0;
  const at=START+i*day+3600000;
  const s=await send(l,'scan','scan'+i,at,{receipt:f.scanReceipt(data,at,SEASON,'s'+i),fault:i===10?'offline':'none'});assert.equal(s.domainStatus,'committed');
  if(i===10){await l.restart();await l.recover();}
  await send(l,'publish','pub'+i,at+1000,{receipt:f.publication('r'+i,at+1000,data),fault:i===5?'lost-recorder-ack':'none'});
  if(i===5){await l.restart();await l.recover();}
  if(i%7===6)await send(l,'cancel','end'+i,at+3000);
  else {await send(l,'confirm','confirm'+i,at+2000,{roundId:'r'+i,sender:f.row.od,value:true});await send(l,'close','end'+i,at+3000);}
  const v=l.inspect();assert.equal(v.audit.coverage,'complete');peak=Math.max(peak,v.totalBytes);
 }
 const v=l.inspect(),s=l.checkpoint();assert.equal(v.headSequence,84);assert.equal(v.recordCount,84);assert.equal(v.outboxCount,0);assert.equal(v.audit.observedRounds,24);assert.equal(s.records.filter(r=>r.phase==='cancelled').length,4);assert.ok(peak<8*1024*1024);
 const old=l.checkpoint();await send(l,'rollover','roll',START+31*day,{newSeasonId:NEXT});assert.equal(l.auditFrozen(SEASON).coverage,'complete');assert.equal(l.inspect().audit.usableForPriority,false);assert.equal(l.inspect().recordBytes,old.control.usedBytes);
});
