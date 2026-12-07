import test from 'node:test';
import assert from 'node:assert/strict';
import {demoDay,demoInventory,demoUsage,payloadBytes,scenarios,MAX_PREVIEW_FILE_BYTES} from '../src/seasonRecorderPreview.mjs';
import {buildSeasonExport,verifySeasonExport,WARN_BYTES,STOP_BYTES} from '../src/seasonRecorderSafety.mjs';
test('DEMO: daily records and monthly inventory are legal, distinct and measured in JSON bytes',()=>{
 const day=demoDay(),inv=demoInventory();
 assert.deepEqual(day.map(r=>r.phase),['scan','published','closed']);
 assert.equal(inv.records.length,93);assert.equal(new Set(inv.records.map(r=>r.recordId)).size,93);
 assert.equal(inv.usedBytes,payloadBytes(inv.records));assert.ok(inv.usedBytes<STOP_BYTES);
 const json=JSON.stringify(buildSeasonExport(inv));assert.equal(verifySeasonExport(json,inv).recordCount,93);assert.ok(Buffer.byteLength(json)<MAX_PREVIEW_FILE_BYTES);
});
test('DEMO: six statuses, exact warning and limit, and actual archive usage',()=>{
 const day=payloadBytes(demoDay()),inv=demoInventory();
 assert.equal(Object.keys(scenarios).length,6);
 assert.equal(demoUsage('normal',day,null),day*15);
 assert.equal(demoUsage('warning',day,null),WARN_BYTES);
 assert.equal(demoUsage('limit',day,null),STOP_BYTES);
 assert.equal(demoUsage('archive',day,inv),inv.usedBytes);
});
test('DEMO: tampered file rejected; verified export does not mutate inventory',()=>{
 const inv=demoInventory(),before=JSON.stringify(inv),doc=buildSeasonExport(inv);
 assert.throws(()=>verifySeasonExport(JSON.stringify({...doc,recordCount:92}),inv));
 assert.throws(()=>verifySeasonExport('{',inv));
 assert.equal(verifySeasonExport(JSON.stringify(doc),inv).verified,true);
 assert.equal(JSON.stringify(inv),before);
});
