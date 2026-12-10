import test from 'node:test';
import assert from 'node:assert/strict';
import {FIXED,buildBusinessBackup} from '../src/backup3Data.mjs';
import {encryptBackupText} from '../src/backup3Envelope.mjs';
import {validateExportPassword,backupFileName,createBackup3File,inspectBackup3Text,MAX_BACKUP_FILE_BYTES} from '../src/backup3PanelLogic.mjs';
const pass='synthetic long passphrase',now=1700000000000;
const main={czlonkowie:[{id:1,nazwa:'Synthetic'}],talie:[],posiadane:{},duplikaty:{}};
const rows=FIXED.map(path=>({path,data:path==='gang/main'?main:null}));
const adapter={discover:async()=>[],readConsistent:async()=>rows};
test('panel validates password confirmation and quiet window before any read',async()=>{
 for(const args of [{password:'short',repeat:'short',quiet:true},{password:pass,repeat:'different',quiet:true},{password:pass,repeat:pass,quiet:false}]){
  await assert.rejects(createBackup3File({...args,adapter:{discover:()=>assert.fail('read before validation')}}));
 }
 assert.doesNotThrow(()=>validateExportPassword(pass,pass,true));
});
test('panel creates encrypted file, validates it and reports accurate summary',async()=>{
 const out=await createBackup3File({adapter,password:pass,repeat:pass,quiet:true,createdAt:now});
 assert.equal(out.filename,backupFileName(now));
 assert.equal(out.summary.present,1);assert.equal(out.summary.missing,7);
 assert.equal(out.summary.activeSeason,'legacy');assert.ok(!out.fileText.includes('Synthetic'));
 assert.deepEqual(await inspectBackup3Text(out.fileText,pass),out.summary);
});
test('panel inspection rejects wrong password and invalid authenticated payload',async()=>{
 const file=await encryptBackupText(buildBusinessBackup(rows,undefined,now),pass);
 await assert.rejects(inspectBackup3Text(file,'incorrect password'));
 const invalid=await encryptBackupText('{}',pass);await assert.rejects(inspectBackup3Text(invalid,pass));
});
test('panel inspection recognizes legacy without relabelling it v3',async()=>{
 assert.deepEqual(await inspectBackup3Text(JSON.stringify({main}),''),{kind:'main-v2-partial'});
 assert.deepEqual(await inspectBackup3Text(JSON.stringify({dane:main}),''),{kind:'main-v1-partial'});
 assert.deepEqual(await inspectBackup3Text(JSON.stringify({typ:'family-gangi',wersja:1}),''),{kind:'gangi-v1-archive-only'});
});
test('panel inspection rejects unknown, oversized, unencrypted v3 formats',async()=>{
 for(const s of ['{}','{',' '.repeat(MAX_BACKUP_FILE_BYTES+1),buildBusinessBackup(rows,undefined,now)])await assert.rejects(inspectBackup3Text(s,pass));
});
