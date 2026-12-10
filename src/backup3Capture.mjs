// Candidate Firebase Web SDK adapter: read only, invoked manually for export.
// No new app subscriptions, no automatic schedule, no writes. Never run on a
// production project until approved. Dependencies are injected for tests.
import {FIXED, firestoreCodec, buildBusinessBackup} from './backup3Data.mjs';
import {encryptBackupText} from './backup3Envelope.mjs';
const PREFIX='porownanie_sezon_';
const season=/^gang\/porownanie_sezon_[A-Za-z0-9_-]{1,128}$/;
const historical=/^gang_backupy\/[A-Za-z0-9_-]{1,200}$/;
const fail=msg=>{throw new Error(msg);};
function checkedSnap(snap,path){
  if(!snap||snap.metadata?.fromCache!==false||snap.metadata?.hasPendingWrites!==false)fail('Odczyt nie jest potwierdzonym stanem serwera.');
  if(snap.ref?.path!==path)fail('Niespójna ścieżka odczytu.');
  return {path,data:snap.exists()?snap.data():null};
}
function ordered(rows,codec){
  if(!Array.isArray(rows))fail('Nieprawidłowy inwentarz.');
  const seen=new Set();
  return JSON.stringify([...rows].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0).map(r=>{
    if(!r||seen.has(r.path)||(!season.test(r.path)&&!historical.test(r.path))||r.data===null)fail('Nieprawidłowy inwentarz dynamiczny.');
    seen.add(r.path);return [r.path,codec.encode(r.data)];
  }));
}
export function createWebReadAdapter(db,sdk){
  const {collection,doc,query,orderBy,documentId,startAt,endAt,getDocsFromServer,runTransaction}=sdk;
  if([collection,doc,query,orderBy,documentId,startAt,endAt,getDocsFromServer,runTransaction].some(fn=>typeof fn!=='function'))fail('Brak wymaganych funkcji Firestore.');
  return {
    async discover(){
      // Do not list the whole gang_data or gang collection. No PIN, logs or token paths.
      const seasons=query(collection(db,'gang'),orderBy(documentId()),startAt(PREFIX),endAt(PREFIX+'\uf8ff'));
      const history=collection(db,'gang_backupy');
      const result=await Promise.all([getDocsFromServer(seasons),getDocsFromServer(history)]);
      return result.flatMap((snap,i)=>{
        if(snap.metadata?.fromCache!==false||snap.metadata?.hasPendingWrites!==false)fail('Inwentarz nie jest potwierdzonym stanem serwera.');
        return snap.docs.map(d=>{
          const path=d.ref?.path;if(!(i===0?season:historical).test(path))fail('Niezaklasyfikowany dokument.');
          const row=checkedSnap(d,path);if(row.data===null)fail('Brak dokumentu w inwentarzu.');return row;
        });
      });
    },
    async readConsistent(paths){
      if(!Array.isArray(paths)||new Set(paths).size!==paths.length||paths.some(p=>!FIXED.includes(p)&&!season.test(p)&&!historical.test(p)))fail('Niedozwolony zakres odczytu.');
      return runTransaction(db,async tx=>{
        const snaps=await Promise.all(paths.map(p=>tx.get(doc(db,...p.split('/')))));
        return snaps.map((snap,i)=>checkedSnap(snap,paths[i]));
      });
    }
  };
}
// Web SDK transaction does not support collection-query reads inside tx.
// Check the dynamic inventory before, inside, and after the read transaction.
// This detects observed changes, but cannot prove absence of all phantoms/ABA
// or unknown docs; for disaster-grade capture require a coordinated quiet window.
// Any error propagates; no partial file, no fallback to cached data.
export async function captureBusinessPayload(adapter,codec=firestoreCodec(),createdAt=Date.now()){
  const before=await adapter.discover();
  const expected=ordered(before,codec);
  const paths=[...FIXED,...before.map(r=>r.path)];
  const rows=await adapter.readConsistent(paths);
  if(!Array.isArray(rows)||rows.length!==paths.length||new Set(rows.map(r=>r.path)).size!==paths.length||rows.some(r=>!paths.includes(r.path)))fail('Niepełny odczyt transakcyjny.');
  const current=rows.filter(r=>!FIXED.includes(r.path));
  if(ordered(current,codec)!==expected)fail('Dane archiwalne zmieniły się podczas odczytu.');
  const after=await adapter.discover();
  if(ordered(after,codec)!==expected)fail('Inwentarz zmienił się podczas odczytu.');
  return buildBusinessBackup(rows,codec,createdAt);
}
export async function captureEncryptedBackup(adapter,password,codec=firestoreCodec(),createdAt=Date.now()){
  return encryptBackupText(await captureBusinessPayload(adapter,codec,createdAt),password);
}
