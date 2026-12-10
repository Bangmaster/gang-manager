// Real synthetic loopback emulator only; run in a fresh emulator instance.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {discoverSynthetic,captureCoveredSynthetic,readLoopback} from './safe-backup-inventory.mjs';
import {openArchive} from './safe-backup-core.mjs';
const project='demo-family-safe-backup',root='projects/'+project+'/databases/(default)/documents';
const key=randomBytes(32),expectedIdentity={project,database:'(default)',schema:1,sourceSha:'a'.repeat(40)};
const plan=[{path:'gang/main',present:true,disposition:'business',schema:{members:{array:{map:{name:'string',level:'int'}}}}},{path:'gang/historia',present:true,disposition:'business',schema:{}},{path:'gang/event',present:false,disposition:'business',schema:null},{path:'gang_data/piny',present:true,disposition:'excluded',schema:null},{path:'fcm_tokens/device',present:true,disposition:'excluded',schema:null}];
async function seed(rows,deletes=[]){
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
 const r=await fetch('http://127.0.0.1:8080/v1/'+root+':commit',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify({writes:[...rows.map(([path,fields])=>({update:{name:root+'/'+path,fields}})),...deletes.map(path=>({delete:root+'/'+path}))]}),redirect:'error',signal:AbortSignal.timeout(15000)});
 assert.equal(r.ok,true,'emulator HTTP '+r.status);return (await r.json()).commitTime;
}
const pause=()=>new Promise(r=>setTimeout(r,30));
test('real emulator: paginated inventory, excluded values, historical boundary and orphan descendants',async()=>{
 const initial=await seed([['gang/main',{members:{arrayValue:{values:[{mapValue:{fields:{name:{stringValue:'Synthetic'},level:{integerValue:'10'}}}}]}}}],['gang/historia',{}],['gang_data/piny',{pin:{stringValue:'SYNTHETIC_PIN'}}],['fcm_tokens/device',{token:{stringValue:'SYNTHETIC_TOKEN'}}]]);
 // Diagnostic matrix, isolated demo fixture, no real data or credentials.
 const endpoint='http://127.0.0.1:8080/v1/'+root+'/gang';
 const auth={Authorization:'Bearer owner'};
 const variants=[
  ['readTime_only',{readTime:initial}],
  ['readTime_mask',{readTime:initial,'mask.fieldPaths':'familyBackupInventoryMarker'}],
  ['readTime_showMissing',{readTime:initial,showMissing:'true'}],
  ['readTime_full',{readTime:initial,showMissing:'true','mask.fieldPaths':'familyBackupInventoryMarker',pageSize:'1'}],
  ['showMissing_without_readTime',{showMissing:'true','mask.fieldPaths':'familyBackupInventoryMarker',pageSize:'1'}],
 ];
 for(const [label,params] of variants){
  const res=await fetch(endpoint+'?'+new URLSearchParams(params),{headers:auth,redirect:'error',signal:AbortSignal.timeout(15000)});
  const body=await res.json();
  // Only service error metadata, in this synthetic fixture. Never output documents.
  const reason=String(body.error?.message??'').replace(/projects\/[^\s,;]+/g,'[resource]').replace(/[^\x20-\x7e]/g,' ').slice(0,250);
  console.log('INVENTORY_PROBE',label,res.status,reason||'OK');
  if(label==='readTime_full'&&res.ok&&body.nextPageToken){
   const next=await fetch(endpoint+'?'+new URLSearchParams({...params,pageToken:body.nextPageToken}),{headers:auth,redirect:'error',signal:AbortSignal.timeout(15000)});
   const n=await next.json();
   console.log('INVENTORY_PROBE next_page',next.status,String(n.error?.message??'OK').replace(/projects\/[^\s,;]+/g,'[resource]').replace(/[^\x20-\x7e]/g,' ').slice(0,250));
  }
 }
 const calls=[];
 const read=async r=>{calls.push(r);return readLoopback(r);};
 const capture=readTime=>captureCoveredSynthetic({key,expectedIdentity,plan,readTime,read,pageSize:1});
 const first=await capture(initial);
 assert.deepEqual(first.counts,{business:2,absent:1,excluded:2});
 assert.ok(calls.some(r=>r.pageToken));
 assert.ok(calls.filter(r=>r.kind==='batch').every(r=>!r.paths.includes('gang_data/piny')&&!r.paths.includes('fcm_tokens/device')));
 const p=openArchive({key,expectedIdentity,expectedInventory:first.expectedInventory,archive:first.archive});
 assert.deepEqual(p.documents.map(d=>d.path),['gang/event','gang/historia','gang/main']);
 assert.ok(!JSON.stringify(p).includes('SYNTHETIC_PIN')&&!JSON.stringify(p).includes('SYNTHETIC_TOKEN'));
 await pause();
 const later=await seed([['gang/orphan/children/item',{value:{stringValue:'SYNTHETIC_ORPHAN'}}],['later_root/item',{value:{stringValue:'SYNTHETIC_LATER'}}]],['fcm_tokens/device']);
 assert.notEqual(initial,later);
 const current=await discoverSynthetic({readTime:later,read,pageSize:1});
 assert.ok(current.some(x=>x.path==='gang/orphan'&&!x.present),'missing parent must be enumerated');
 assert.ok(current.some(x=>x.path==='gang/orphan/children/item'&&x.present),'orphan descendant must be enumerated');
 assert.ok(current.some(x=>x.path==='later_root/item'&&x.present),'new root must be enumerated at later boundary');
 assert.ok(!current.some(x=>x.path==='fcm_tokens/device'),'deleted root document absent at later boundary');
 const before=calls.filter(r=>r.kind==='batch').length;
 await assert.rejects(capture(later),/INVENTORY_INVALID/);
 assert.equal(calls.filter(r=>r.kind==='batch').length,before);
 const oldInventory=await discoverSynthetic({readTime:initial,read,pageSize:1});
 assert.ok(oldInventory.some(x=>x.path==='fcm_tokens/device'&&x.present),'deleted root retained at historical boundary');
 assert.ok(!oldInventory.some(x=>x.path.startsWith('later_root/')),'later root excluded at historical boundary');
 assert.ok(!oldInventory.some(x=>x.path.startsWith('gang/orphan')),'later descendants excluded at historical boundary');
 const historical=await capture(initial);
 assert.equal(openArchive({key,expectedIdentity,expectedInventory:historical.expectedInventory,archive:historical.archive}).documentsDigest,p.documentsDigest);
});
