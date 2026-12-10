// Real loopback Firestore emulator test only. No production endpoint, SDK credentials or deployment.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {captureSynthetic,publishVerified} from './safe-backup-capture.mjs';
import {openArchive} from './safe-backup-core.mjs';

const project='demo-family-safe-backup', database='(default)';
const prefix='projects/'+project+'/databases/'+database+'/documents';
const url='http://127.0.0.1:8080/v1/'+prefix;
async function post(operation,body){
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080','loopback emulator required');
 assert.ok(['commit','batchGet'].includes(operation));
 const res=await fetch(url+':'+operation,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
 assert.equal(res.ok,true,'emulator HTTP '+res.status);
 return res.json();
}
test('real emulator: historical readTime, native types, missing document and verified local archive',async()=>{
 const expectedIdentity={project,database,schema:1,sourceSha:'a'.repeat(40)},key=randomBytes(32);
 const expectedInventory=[{path:'gang/main',present:true,fields:['x']},{path:'gang/event',present:false,fields:[]},{path:'gang/historia',present:true,fields:[]}];
 const name=prefix+'/gang/main',history=prefix+'/gang/historia';
 const values=[{integerValue:'9223372036854775807'},{integerValue:'-9223372036854775808'},{doubleValue:1.5},{timestampValue:'2026-01-02T03:04:05.123456Z'},{bytesValue:'AAEC'},{referenceValue:prefix+'/gang/event'},{geoPointValue:{latitude:1,longitude:2}},{nullValue:null},{booleanValue:true},{stringValue:'SYNTHETIC'},{mapValue:{fields:{b:{integerValue:'2'},a:{integerValue:'1'}}}}];
 const first=await post('commit',{writes:[{update:{name,fields:{x:{arrayValue:{values}}}}},{update:{name:history,fields:{}}}]});
 assert.equal(typeof first.commitTime,'string');
 await new Promise(resolve=>setTimeout(resolve,30));
 const changed=await post('commit',{writes:[{update:{name,fields:{x:{stringValue:'LATER'}}}}]});
 assert.notEqual(changed.commitTime,first.commitTime);
 const readTime=first.commitTime;
 const responses=await post('batchGet',{documents:expectedInventory.map(d=>prefix+'/'+d.path),readTime});
 const archive=captureSynthetic({key,expectedIdentity,expectedInventory,readTime,responses});
 const proof=openArchive({key,expectedIdentity,expectedInventory,archive});
 const a=proof.documents.find(d=>d.path==='gang/main').value[1][0][1][1];
 assert.deepEqual(a,[['int','9223372036854775807'],['int','-9223372036854775808'],['double','3ff8000000000000'],['timestamp','1767323045',123456000],['bytes','AAEC'],['ref',prefix+'/gang/event'],['geo','3ff0000000000000','4000000000000000'],['null'],['bool',true],['string','SYNTHETIC'],['map',[['a',['int','1']],['b',['int','2']]]]]);
 assert.equal(proof.documents.find(d=>d.path==='gang/event').value,null);
 assert.deepEqual(proof.documents.find(d=>d.path==='gang/historia').value,['map',[]]);
 const directory=await mkdtemp(join(tmpdir(),'family-backup-emulator-'));
 try{
  const result=await publishVerified({directory,name:'family-emulator.safe',archive,key,expectedIdentity,expectedInventory});
  assert.equal(result.status,'VERIFIED_LOCAL');
  assert.deepEqual(await readFile(join(directory,'family-emulator.safe')),archive);
 }finally{await rm(directory,{recursive:true,force:true});}
});
