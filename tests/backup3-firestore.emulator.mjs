// Run only with an isolated, freshly started demo-family-backup3 emulator.
// This file is deliberately NOT part of the offline test glob.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as appSdk from 'firebase/app';
import * as sdk from 'firebase/firestore';
import {createDemoRestoreAdapter} from '../src/backup3DemoAdapter.mjs';
import {FIXED,firestoreCodec,buildBusinessBackup} from '../src/backup3Data.mjs';
import {captureEncryptedBackup,captureBusinessPayload} from '../src/backup3Capture.mjs';
import {encryptBackupText} from '../src/backup3Envelope.mjs';
import {prepareRestore} from '../src/backup3Restore.mjs';
const host=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:[0-9]{1,5}$/.test(host||''))throw Error('Required loopback FIRESTORE_EMULATOR_HOST. No production connection.');
const port=Number(host.split(':')[1]);
const codec=firestoreCodec(sdk);
const now=1700000000000,password='synthetic emulator only passphrase';
const confirm={confirm:'PRZYWRÓĆ',maintenanceConfirmed:true};
function fixture(name,active){
 const main={czlonkowie:[{id:1,nazwa:name}],talie:[],posiadane:{},duplikaty:{},aktywnaWymiana:{potwierdzoneTs:{a:new sdk.Timestamp(1700000000,123456000)}}};
 const rows=FIXED.map(path=>({path,data:null}));const put=(path,data)=>{const r=rows.find(x=>x.path===path);if(r)r.data=data;else rows.push({path,data});};
 put('gang/main',main);put('gang/porownanie_sezony',{aktywny:active,historia:[{id:'legacy',zakonczono:now,gangow:0}]});put('gang/porownanie_sezon_'+active,{gangi:{}});put('gang/porownanie_sezon_legacy',{gangi:{}});put('gang_backupy/root',{timestamp:now,powod:'auto',data:'test',main,eventBackupId:null});return rows;
}
const payload=rows=>buildBusinessBackup(rows,codec,now);
const pack=rows=>encryptBackupText(payload(rows),password);
test('demo Firestore: empty then protected replacement, native Timestamp and exact IDs',async()=>{
 const a=createDemoRestoreAdapter(appSdk,sdk,{port});
 try{
  const first=fixture('Synthetic A','active1'), second=fixture('Synthetic B','active2');
  const p=await prepareRestore({adapter:a,fileText:await pack(first),password,codec});assert.equal(p.summary.mode,'empty');assert.equal((await p.execute(confirm)).status,'verified');
  assert.equal(await captureBusinessPayload(a,codec,now),payload(first));
  const protectedFile=await captureEncryptedBackup(a,password,codec,now);
  const q=await prepareRestore({adapter:a,fileText:await pack(second),password,codec});assert.equal(q.summary.mode,'populated');
  await assert.rejects(q.execute(confirm));assert.equal((await q.execute({...confirm,preCopyText:protectedFile,preCopyPassword:password})).status,'verified');
  assert.equal(await captureBusinessPayload(a,codec,now),payload(second));
  const conflict=await prepareRestore({adapter:a,fileText:await pack(first),password,codec});
  const preCopy=await captureEncryptedBackup(a,password,codec,now);
  await sdk.setDoc(sdk.doc(a.db,'gang','main'),{syntheticConcurrent:true},{merge:true});
  await assert.rejects(conflict.execute({...confirm,preCopyText:preCopy,preCopyPassword:password}),/zmienił się/);
 }finally{await a.close();}
});
