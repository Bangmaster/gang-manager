import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,emptyLocal,localStep,localView,verifyLocal,LOCAL_COUNT,LOCAL_BYTES} from '../src/seasonRecorderLocalSafe.mjs';
test('LOCAL SAFE stable fixture identity, duplicates and no mutation',()=>{
 const initial=emptyLocal();let x=localStep(initial,'stage',1);
 assert.equal(initial.pending.length,0);assert.equal(x.status,'queued');
 x=localStep(x.state,'stage',1);assert.equal(x.status,'already-pending');assert.equal(x.view.pending,1);
 x=localStep(x.state,'lost-ack');assert.equal(x.view.pending,1);assert.equal(x.view.receipts,1);
 x=localStep(JSON.parse(JSON.stringify(x.state)),'recover');assert.match(x.status,/duplicate/);assert.equal(x.view.pending,0);assert.equal(x.view.receipts,1);
 assert.equal(localStep(x.state,'stage',1).status,'already-received');
});
test('LOCAL SAFE bounded queue and batches, no silent eviction',()=>{
 let s=emptyLocal();for(let i=0;i<LOCAL_COUNT;i++)s=localStep(s,'stage',i).state;
 const refused=localStep(s,'stage',LOCAL_COUNT);assert.equal(refused.status,'limit');assert.equal(refused.view.pending,LOCAL_COUNT);assert.ok(refused.view.bytes<=LOCAL_BYTES);
 const next=localStep(s,'recover');assert.equal(next.view.pending,LOCAL_COUNT-3);assert.equal(next.view.receipts,3);assert.equal(s.pending.length,LOCAL_COUNT);
});
test('LOCAL SAFE reject corrupt, foreign and duplicate entries',()=>{
 const s=localStep(emptyLocal(),'stage',1).state;
 assert.throws(()=>verifyLocal({...s,version:2}));assert.throws(()=>verifyLocal({...s,pending:[...s.pending,...s.pending]}));
 const bad=JSON.parse(JSON.stringify(s));bad.pending[0].record.eventId='foreign';assert.throws(()=>localView(bad));
 assert.throws(()=>localStep(s,'stage',93));
});

test('LOCAL SAFE canonical cache cannot be poisoned by callers',()=>{const a=fixture(1);a.record.eventId='changed';assert.notEqual(fixture(1).record.eventId,'changed');assert.throws(()=>verifyLocal({version:1,pending:[a],receipts:[]}));});
