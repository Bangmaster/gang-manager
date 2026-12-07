import test from 'node:test';
import assert from 'node:assert/strict';
import {demoDay,payloadBytes} from '../src/seasonRecorderPreview.mjs';
import {buildSeasonExport} from '../src/seasonRecorderSafety.mjs';
import {archivePhrase,archiveLabTransition,createArchiveLabState,createArchiveLabStore,LAB_BATCH} from '../src/seasonRecorderArchiveLab.mjs';
const owner={id:'owner',role:'owner'},other={id:'other',role:'owner'};
const copy=x=>JSON.parse(JSON.stringify(x));
function setup(days=4){
 const records=Array.from({length:days},(_,i)=>demoDay(i)).flat();
 const inv={archiveSeasonId:'demo-2026-01',activeSeasonId:'demo-2026-02',usedBytes:payloadBytes(records),records,exportedAt:Date.UTC(2026,1,1)};
 return {inv,file:JSON.stringify(buildSeasonExport(inv)),s:createArchiveLabState(inv)};
}
const cmd=(s,type,file,extra={})=>({type,file,operationId:'op-1',expectedRevision:s.revision,phrase:archivePhrase(s.control.archiveSeasonId),...extra});
const go=(s,type,file,extra={},actor=owner)=>archiveLabTransition(s,cmd(s,type,file,extra),actor);
function approved(x){return go(go(x.s,'verify',x.file),'approve',x.file);}
test('read-back verification and approval preserve inventory and ledger; no mutation',()=>{
 const x=setup(),before=copy(x.s),v=go(x.s,'verify',x.file),a=go(v,'approve',x.file);
 assert.deepEqual(x.s,before);assert.deepEqual(a.records,x.s.records);assert.deepEqual(a.control,x.s.control);assert.equal(v.operation.status,'verified');assert.equal(a.operation.status,'approved');
});
test('no lab state, wrong actor or stale revision cannot start',()=>{
 const x=setup();
 for(const actor of [{role:'member',id:'m'},null])assert.throws(()=>go(x.s,'verify',x.file,{},actor));
 assert.throws(()=>go({...x.s,lab:false},'verify',x.file));
 assert.throws(()=>go(x.s,'verify',x.file,{expectedRevision:9}));
});
test('active season, generation mismatch, or ledger mismatch blocks verification or continuation',()=>{
 const x=setup(),a=approved(x);
 assert.throws(()=>go({...x.s,control:{...x.s.control,activeSeasonId:x.s.control.archiveSeasonId}},'verify',x.file));
 assert.throws(()=>go({...x.s,control:{...x.s.control,usedBytes:x.s.control.usedBytes+1}},'verify',x.file));
 for(const patch of [{generation:2},{activeSeasonId:'demo-2026-03'},{usedBytes:0}])assert.throws(()=>go({...a,control:{...a.control,...patch}},'batch',x.file));
});
test('bad, foreign, truncated and changed files rejected before authorization',()=>{
 const x=setup(),doc=JSON.parse(x.file);
 for(const file of ['{',x.file.slice(0,-1),JSON.stringify({...doc,seasonId:'other'}),JSON.stringify({...doc,records:doc.records.slice(1)}),JSON.stringify({...doc,payloadBytes:1})])assert.throws(()=>go(x.s,'verify',file));
});
test('verification must match independent full inventory: missing or duplicate record blocked',()=>{
 const x=setup();
 for(const records of [x.s.records.slice(1),[...x.s.records,x.s.records[0]]])assert.throws(()=>go({...x.s,records},'verify',x.file));
});
test('verify alone cannot release or finalize; approval requires exact phrase and same file',()=>{
 const x=setup(),v=go(x.s,'verify',x.file);
 for(const type of ['batch','finalize'])assert.throws(()=>go(v,type,x.file));
 assert.throws(()=>go(v,'approve',x.file,{phrase:'tak'}));
 assert.throws(()=>go(v,'approve',x.file+' '));
});
test('one operation and one owner; stale operation IDs refused',()=>{
 const x=setup(),v=go(x.s,'verify',x.file);
 assert.throws(()=>go(v,'verify',x.file,{operationId:'op-2'}));
 assert.throws(()=>go(v,'approve',x.file,{},other));
 assert.throws(()=>go(v,'approve',x.file,{operationId:'op-2'}));
});
test('bounded batches keep original ledger until separate finalization',()=>{
 const x=setup(),a=approved(x),b=go(a,'batch',x.file);
 assert.equal(a.records.length,12);assert.equal(b.records.length,12-LAB_BATCH);assert.equal(b.operation.cursor,LAB_BATCH);
 assert.equal(b.control.usedBytes,x.s.control.usedBytes);assert.throws(()=>go(b,'finalize',x.file));
 const c=go(b,'batch',x.file);assert.equal(c.records.length,0);assert.equal(c.control.usedBytes,x.s.control.usedBytes);
 const d=go(c,'finalize',x.file);assert.equal(d.control.usedBytes,0);assert.equal(d.control.archiveSeasonId,x.inv.activeSeasonId);assert.equal(d.control.generation,2);assert.equal(d.operation.status,'completed');
 assert.throws(()=>go(d,'finalize',x.file));
});
test('wrong file after approval pauses, preserves data and requires new approval',()=>{
 const x=setup(),a=approved(x),p=go(a,'batch',x.file+' ');
 assert.equal(p.operation.status,'paused');assert.deepEqual(p.records,a.records);assert.deepEqual(p.control,a.control);
 assert.throws(()=>go(p,'batch',x.file));assert.throws(()=>go(p,'approve','{'));
 assert.equal(go(go(p,'approve',x.file),'batch',x.file).operation.cursor,LAB_BATCH);
});
test('changed or missing live records and foreign records pause without deleting anything',()=>{
 const x=setup(),a=approved(x);
 for(const records of [a.records.slice(1),[...a.records,a.records[0]],a.records.map((r,i)=>i===0?{...r,seasonId:'other'}:r),a.records.map((r,i)=>i===0?{...r,at:'bad'}:r)]){
  const modified={...a,records},p=go(modified,'batch',x.file);
  assert.equal(p.operation.status,'paused');assert.deepEqual(p.records,records);assert.deepEqual(p.control,a.control);assert.throws(()=>go(p,'approve',x.file));
 }
});
test('unrelated record appearing before finalization cannot be removed or reset ledger',()=>{
 const x=setup(1),a=go(approved(x),'batch',x.file);
 const tampered={...a,records:[x.s.records[0]]},p=go(tampered,'finalize',x.file);
 assert.equal(p.operation.status,'paused');assert.deepEqual(p.records,tampered.records);assert.equal(p.control.usedBytes,x.s.control.usedBytes);
});
test('pause and serialized checkpoint survive simulated restart; reapproval uses exact original file',()=>{
 const x=setup(),b=go(approved(x),'batch',x.file),p=go(b,'pause');
 const restored=copy(p);assert.throws(()=>go(restored,'batch',x.file));
 const resumed=go(restored,'approve',x.file),end=go(resumed,'batch',x.file);
 assert.equal(end.operation.cursor,12);assert.equal(go(end,'finalize',x.file).control.usedBytes,0);
});
test('concurrent approvals and batches serialize: one wins the revision race',async()=>{
 const x=setup(),store=createArchiveLabStore(go(x.s,'verify',x.file));
 const a=cmd(store.snapshot(),'approve',x.file);
 assert.deepEqual((await Promise.allSettled([store.execute(a,owner),store.execute(a,owner)])).map(r=>r.status).sort(),['fulfilled','rejected']);
 const b=cmd(store.snapshot(),'batch',x.file);
 assert.deepEqual((await Promise.allSettled([store.execute(b,owner),store.execute(b,owner)])).map(r=>r.status).sort(),['fulfilled','rejected']);
 assert.equal(store.snapshot().operation.cursor,LAB_BATCH);
});
test('offline and precommit failures preserve state and can be retried explicitly',async()=>{
 const x=setup(),s=approved(x),store=createArchiveLabStore(s),b=cmd(s,'batch',x.file);
 for(const fault of ['before','precommit']){await assert.rejects(store.execute(b,owner,{fault}));assert.deepEqual(store.snapshot(),s);}
 assert.equal((await store.execute(b,owner)).operation.cursor,LAB_BATCH);
});
test('lost ack cannot replay a committed batch; resume from authoritative checkpoint',async()=>{
 const x=setup(),s=approved(x),store=createArchiveLabStore(s),b=cmd(s,'batch',x.file);
 await assert.rejects(store.execute(b,owner,{fault:'aftercommit'}));assert.equal(store.snapshot().operation.cursor,LAB_BATCH);
 await assert.rejects(store.execute(b,owner));
 const reopened=createArchiveLabStore(store.snapshot()),p=await reopened.execute(cmd(reopened.snapshot(),'pause'),owner);
 const a=await reopened.execute(cmd(p,'approve',x.file),owner),c=await reopened.execute(cmd(a,'batch',x.file),owner);
 const f=await reopened.execute(cmd(c,'finalize',x.file),owner);assert.equal(f.control.usedBytes,0);
});
test('empty archived season still requires verification, explicit approval and finalization',()=>{
 const x=setup(0),a=approved(x);assert.throws(()=>go(a,'batch',x.file));
 const f=go(a,'finalize',x.file);assert.equal(f.operation.status,'completed');assert.equal(f.control.archiveSeasonId,x.inv.activeSeasonId);
});
test('full month: 93 records, maximum 10 per explicit batch, no premature reset',()=>{
 const x=setup(31);let s=approved(x),steps=0;
 while(s.records.length){const prior=s.records.length;s=go(s,'batch',x.file);assert.ok(prior-s.records.length<=LAB_BATCH);assert.equal(s.control.usedBytes,x.s.control.usedBytes);steps++;}
 assert.equal(steps,10);assert.equal(go(s,'finalize',x.file).control.usedBytes,0);
});
