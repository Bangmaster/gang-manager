import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FIXED,parseBusinessBackup} from '../src/backup3Data.mjs';
import {createWebReadAdapter,captureBusinessPayload,captureEncryptedBackup} from '../src/backup3Capture.mjs';
import {decryptBackupText} from '../src/backup3Envelope.mjs';
const main={czlonkowie:[{id:1,nazwa:'Synthetic'}],talie:[],posiadane:{},duplikaty:{}};
const data=new Map([['gang/main',main],['gang/porownanie_sezony',{aktywny:'test',historia:[]}],['gang/porownanie_sezon_test',{gangi:{}}],['gang_backupy/test',{timestamp:1700000000000,main}]]);
function mock({before=data,tx=data,after=data,failRead=false,cache=false,pending=false,queryCache=false}={}){
  const calls=[];let discoveries=0;
  const snapshot=(path,source)=>({ref:{path},metadata:{fromCache:cache,hasPendingWrites:pending},exists:()=>source.has(path),data:()=>source.get(path)});
  const sdk={collection:(db,path)=>({path}),doc:(db,...parts)=>({path:parts.join('/')}),query:(ref,...constraints)=>({...ref,constraints}),orderBy:x=>['order',x],documentId:()=> '__name__',startAt:x=>['start',x],endAt:x=>['end',x],
    getDocsFromServer:async ref=>{calls.push(['query',ref.path,ref.constraints]);const source=discoveries++<2?before:after;return {metadata:{fromCache:queryCache,hasPendingWrites:false},docs:[...source.keys()].filter(p=>ref.path==='gang'?p.startsWith('gang/porownanie_sezon_'):p.startsWith('gang_backupy/')).map(p=>snapshot(p,source))};},
    runTransaction:async (db,fn)=>{calls.push(['transaction']);return fn({get:async ref=>{calls.push(['read',ref.path]);if(failRead)throw Error('permission-denied');return snapshot(ref.path,tx);}});}};
  return {adapter:createWebReadAdapter({},sdk),calls};
}
test('manual capture only reads exact fixed and discovered business paths; no writes',async()=>{const {adapter,calls}=mock();const p=parseBusinessBackup(await captureBusinessPayload(adapter));assert.equal(p.manifest.present,4);assert.equal(p.manifest.activeSeason,'test');assert.equal(p.manifest.historySnapshots,1);assert.deepEqual(calls.filter(c=>c[0]==='query').map(c=>c[1]),['gang','gang_backupy','gang','gang_backupy']);assert.deepEqual(calls.filter(c=>c[0]==='read').map(c=>c[1]),[...FIXED,'gang/porownanie_sezon_test','gang_backupy/test']);assert.equal(calls.find(c=>c[0]==='query')[2][1][1],'porownanie_sezon_');});
test('permission errors propagate without an empty fallback',async()=>{await assert.rejects(()=>captureBusinessPayload(mock({failRead:true}).adapter),/permission-denied/);});
test('cache and pending local data rejected rather than called server inventory',async()=>{for(const opts of [{cache:true},{pending:true},{queryCache:true}])await assert.rejects(()=>captureBusinessPayload(mock(opts).adapter),/stanem serwera/);});
test('same IDs but changed archive contents during transaction rejected',async()=>{const tx=new Map(data);tx.set('gang/porownanie_sezon_test',{gangi:{},note:'changed'});await assert.rejects(()=>captureBusinessPayload(mock({tx}).adapter),/zmieniły/);});
test('new archive added after transaction rejected',async()=>{const after=new Map(data);after.set('gang/porownanie_sezon_new',{gangi:{}});await assert.rejects(()=>captureBusinessPayload(mock({after}).adapter),/Inwentarz zmienił/);});
test('disappearing snapshot during transaction rejects export',async()=>{const tx=new Map(data);tx.delete('gang_backupy/test');await assert.rejects(()=>captureBusinessPayload(mock({tx}).adapter),/inwentarz dynamiczny/);});
test('omitted transaction document rejected even if everything else stable',async()=>{const {adapter}=mock();const bad={...adapter,readConsistent:async p=>(await adapter.readConsistent(p)).slice(1)};await assert.rejects(()=>captureBusinessPayload(bad),/Niepełny odczyt/);});
test('stable mock inventory produces one decryptable file with all sections',async()=>{const file=await captureEncryptedBackup(mock().adapter,'Synthetic passphrase 42');const p=parseBusinessBackup(await decryptBackupText(file,'Synthetic passphrase 42'));assert.equal(p.rows.length,10);assert.equal(p.manifest.activeSeason,'test');});
