// EMULATOR ONLY. No production config, no credentials from application, no rules changes.
import test,{after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {buildScanRecord,buildCancelRecord,recordBytes} from '../src/seasonRecorder.mjs';
import {persistRecord} from '../src/seasonRecorderSafety.mjs';
import {createRecorderStore,ACTIVE_SEASON_PATH,RECORDER_CONTROL_PATH,RECORDER_COLLECTION} from '../src/seasonRecorderStore.mjs';
const project='demo-family-recorder';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Local Firestore emulator required.');
const app=initializeApp({projectId:project},'recorder-emulator-test'),second=initializeApp({projectId:project},'recorder-emulator-test-second');
const db=getFirestore(app),db2=getFirestore(second);
const START=1796500000000,NOW=START+86400000;
const season=db.doc(ACTIVE_SEASON_PATH),control=db.doc(RECORDER_CONTROL_PATH),main=db.doc('gang/main');
const setup=(d,wrapper=fn=>d.runTransaction(fn))=>createRecorderStore({ref:path=>d.doc(path),transact:wrapper});
const base={aktywny:'current',rozpoczeto:START,historia:[]},mainData={sentinel:'untouched'};
const data={talie:Array.from({length:15},(_,i)=>({id:'t'+i,nazwa:'T'+i,numer:i+1,karty:Array.from({length:9},(_,j)=>({nazwa:'C'+j,typ:j===8?'diamentowa':'złota'})),nagroda_amunicja:500})),czlonkowie:[{id:'a',nazwa:'A',krag:1}],posiadane:{},duplikaty:{}};
const scan=(x={})=>buildScanRecord({seasonId:'current',scanId:'s1',at:START+1000,data,...x});
const read=async r=>(await r.get()).data();
const save=(store,r,opts={})=>persistRecord(store,r,{now:NOW,...opts});
const rows=async()=> (await db.collection(RECORDER_COLLECTION).get()).docs.filter(x=>x.id!=='control');
const err=code=>Object.assign(Error(code),{code});
beforeEach(async()=>{
 const resp=await fetch('http://127.0.0.1:8080/emulator/v1/projects/'+project+'/databases/(default)/documents',{method:'DELETE'});assert.ok(resp.ok);
 await Promise.all([season.set(base),control.set({enabled:true,usedBytes:0,archiveSeasonId:'current'}),main.set(mainData)]);
});
after(async()=>{await Promise.all([db.terminate(),db2.terminate()]);await Promise.all([deleteApp(app),deleteApp(second)]);});
test('two actual emulator clients race same record; one write and one usage increment',async()=>{const r=scan();const x=await Promise.all([save(setup(db),r),save(setup(db2),r)]);assert.deepEqual(x.map(x=>x.status).sort(),['created','duplicate']);assert.equal((await rows()).length,1);assert.equal((await read(control)).usedBytes,recordBytes(r));assert.deepEqual(await read(main),mainData);assert.deepEqual(await read(season),base);});
test('two actual emulator clients race remaining budget; one record only',async()=>{const r=scan(),q=scan({scanId:'s2'}),stopBytes=Math.max(recordBytes(r),recordBytes(q));const x=await Promise.all([save(setup(db),r,{warnBytes:1,stopBytes}),save(setup(db2),q,{warnBytes:1,stopBytes})]);assert.deepEqual(x.map(x=>x.status).sort(),['created','limit']);assert.equal((await rows()).length,1);assert.ok((await read(control)).usedBytes<=stopBytes);});
test('authoritative season overrides stale metadata and freezes unarchived season',async()=>{const r=scan();await save(setup(db),r);const before=(await read(control)).usedBytes;await control.update({seasonId:'current',seasonStart:START});await season.set({aktywny:'next',rozpoczeto:START+2000,historia:[]});assert.equal((await save(setup(db),scan({scanId:'old'}))).status,'stale-season');assert.equal((await save(setup(db),r)).status,'duplicate');const q=scan({seasonId:'next',at:START+3000});assert.equal((await save(setup(db),q)).status,'archive-required');assert.equal((await read(control)).usedBytes,before);assert.equal((await rows()).length,1);});
test('real transaction aborted after staged writes rolls back both documents',async()=>{const r=scan(),s=setup(db,fn=>db.runTransaction(async tx=>{await fn(tx);throw err('permission-denied');}));assert.equal((await save(s,r)).status,'failed');assert.equal((await rows()).length,0);assert.equal((await read(control)).usedBytes,0);assert.deepEqual(await read(main),mainData);});
test('lost acknowledgement after real commit does not create second record',async()=>{let first=true;const r=scan(),s=setup(db,async fn=>{const out=await db.runTransaction(fn);if(first){first=false;throw err('unavailable');}return out;});const result=await save(s,r);assert.equal(result.status,'duplicate');assert.equal(result.attempts,2);assert.equal((await rows()).length,1);assert.equal((await read(control)).usedBytes,recordBytes(r));});
test('missing control or authoritative season cannot create any document',async()=>{await control.delete();assert.equal((await save(setup(db),scan())).status,'control-unavailable');await control.set({enabled:true,usedBytes:0,archiveSeasonId:'current'});await season.delete();assert.equal((await save(setup(db),scan())).status,'control-unavailable');assert.equal((await rows()).length,0);});

test('cancellation record atomic, idempotent and frozen after rollover in actual emulator',async()=>{
 const r=buildCancelRecord({seasonId:'current',roundId:'r1',at:START+1000,kind:'złote',finalRows:[],confirmedSenders:[]});
 const x=await Promise.all([save(setup(db),r),save(setup(db2),r)]);
 assert.deepEqual(x.map(x=>x.status).sort(),['created','duplicate']);assert.equal((await rows()).length,1);assert.equal((await read(control)).usedBytes,recordBytes(r));
 await season.set({aktywny:'next',rozpoczeto:START+2000,historia:[]});
 assert.equal((await save(setup(db),r)).status,'duplicate');
 const old=buildCancelRecord({seasonId:'current',roundId:'r2',at:START+1500,kind:'złote',finalRows:[],confirmedSenders:[]});
 assert.equal((await save(setup(db),old)).status,'stale-season');assert.equal((await rows()).length,1);assert.deepEqual(await read(main),mainData);
});
