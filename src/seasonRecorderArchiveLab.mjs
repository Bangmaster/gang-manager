// ARCHIVE SAFETY 1.0: offline reference model ONLY. No SDK, browser integration or real storage.
// The entire state is a synthetic fixture; transitions return a new value, never mutate input.
import {createHash} from 'node:crypto';
import {buildSeasonExport,verifySeasonExport,STOP_BYTES} from './seasonRecorderSafety.mjs';
import {recordBytes} from './seasonRecorder.mjs';
const requireOk=(v,m)=>{if(!v)throw Error('Archive LAB: '+m);};
const id=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const clone=x=>JSON.parse(JSON.stringify(x));
const canon=x=>Array.isArray(x)?x.map(canon):x!==null&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const hash=x=>createHash('sha256').update(x,'utf8').digest('hex');
const sortRecords=r=>[...r].sort((a,b)=>a.recordId<b.recordId?-1:a.recordId>b.recordId?1:0);
const bytes=r=>r.reduce((n,x)=>n+recordBytes(x),0);
export const LAB_BATCH=10;
const MAX_FILE=STOP_BYTES*2+4096;
function checkState(s){
 requireOk(s?.lab===true&&int(s.revision)&&s.revision<Number.MAX_SAFE_INTEGER,'tylko stan laboratoryjny');
 const c=s.control;
 requireOk(c&&id(c.activeSeasonId)&&id(c.archiveSeasonId)&&int(c.generation)&&c.generation<Number.MAX_SAFE_INTEGER&&int(c.usedBytes)&&c.usedBytes<=STOP_BYTES,'błędna kontrola');
 requireOk(c.activeSeasonId!==c.archiveSeasonId,'sezon nie jest zamrożony');
 requireOk(Array.isArray(s.records)&&s.records.length<=STOP_BYTES/100,'błędny inwentarz');
}
function readFile(file){
 requireOk(typeof file==='string'&&Buffer.byteLength(file,'utf8')<=MAX_FILE,'błędny plik lub rozmiar');
 return JSON.parse(file);
}
function initialInventory(s,doc){
 return {archiveSeasonId:s.control.archiveSeasonId,activeSeasonId:s.control.activeSeasonId,usedBytes:s.control.usedBytes,records:s.records,exportedAt:doc.exportedAt};
}
function bind(s,op){
 const c=s.control;
 requireOk(op&&id(op.id)&&id(op.owner)&&['verified','approved','paused'].includes(op.status),'brak operacji');
 requireOk(op.generation===c.generation&&op.archiveSeasonId===c.archiveSeasonId&&op.activeSeasonId===c.activeSeasonId&&op.usedBytes===c.usedBytes,'zmiana sezonu, generacji lub licznika');
 requireOk(int(op.count)&&int(op.cursor)&&op.cursor<=op.count&&typeof op.digest==='string'&&/^[a-f0-9]{64}$/.test(op.digest),'błędny checkpoint');
}
function inspectRemaining(s,op,file){
 bind(s,op);
 const doc=readFile(file);
 requireOk(hash(file)===op.digest,'inny plik niż zweryfikowany');
 requireOk(doc.seasonId===op.archiveSeasonId&&doc.recordCount===op.count&&doc.payloadBytes===op.usedBytes&&Array.isArray(doc.records)&&doc.records.length===op.count,'niezgodny manifest');
 // The file was validated in full at verify, and the exact bytes are bound to this operation.
 // Independent comparison against ALL remaining synthetic records; no silent missing/extra records.
 const expected=doc.records.slice(op.cursor);
 requireOk(s.records.every(r=>r?.seasonId===op.archiveSeasonId)&&same(sortRecords(s.records),expected),'inwentarz zmienił się lub nie odpowiada checkpointowi');
 return expected;
}
function advance(s,patch){
 return clone({...s,...patch,revision:s.revision+1});
}
export function archivePhrase(seasonId){return 'ARCHIWIZUJ '+seasonId;}
export function createArchiveLabState(inventory){
 const doc=buildSeasonExport(inventory);
 return {lab:true,revision:0,control:{activeSeasonId:inventory.activeSeasonId,archiveSeasonId:inventory.archiveSeasonId,usedBytes:inventory.usedBytes,generation:1},records:clone(doc.records),operation:null};
}
// actor is a SIMULATED trusted identity, not a production authentication mechanism.
// The storage transaction in production is a separate, unapproved design task.
export function archiveLabTransition(s,command,actor){
 checkState(s);
 requireOk(actor?.role==='owner'&&id(actor.id),'brak uprawnień właściciela (symulacja)');
 requireOk(command&&command.expectedRevision===s.revision,'nieaktualna rewizja');
 const {type,file,operationId,phrase}=command,op=s.operation;
 requireOk(id(operationId),'brak ID operacji');
 if(type==='verify'){
  requireOk(op===null,'operacja już istnieje');
  const doc=readFile(file);
  const inv=initialInventory(s,doc);
  verifySeasonExport(file,inv);
  const operation={id:operationId,owner:actor.id,status:'verified',digest:hash(file),archiveSeasonId:s.control.archiveSeasonId,activeSeasonId:s.control.activeSeasonId,generation:s.control.generation,usedBytes:s.control.usedBytes,count:doc.recordCount,cursor:0};
  return advance(s,{operation});
 }
 bind(s,op);
 requireOk(op.id===operationId&&op.owner===actor.id,'inna operacja lub właściciel');
 if(type==='pause'){
  requireOk(op.status==='approved'||op.status==='verified','nie można wstrzymać');
  return advance(s,{operation:{...op,status:'paused'}});
 }
 if(type==='approve'){
  requireOk(op.status==='verified'||op.status==='paused','najpierw weryfikacja lub wznowienie');
  requireOk(phrase===archivePhrase(op.archiveSeasonId),'brak jawnej zgody');
  inspectRemaining(s,op,file);
  return advance(s,{operation:{...op,status:'approved'}});
 }
 requireOk(type==='batch'||type==='finalize','nieznane polecenie');
 requireOk(op.status==='approved','brak zgody lub wymagane wznowienie');
 let remaining;
 try{remaining=inspectRemaining(s,op,file);}
 catch{
  // Fail closed; do not make a destructive change. Explicit re-approval is required.
  return advance(s,{operation:{...op,status:'paused'}});
 }
 if(type==='batch'){
  requireOk(remaining.length>0,'brak rekordów, wymagane osobne zakończenie');
  const n=Math.min(LAB_BATCH,remaining.length);
  return advance(s,{records:remaining.slice(n),operation:{...op,cursor:op.cursor+n}});
 }
 requireOk(op.cursor===op.count&&s.records.length===0&&remaining.length===0,'niepełna archiwizacja');
 // Only simulated finalization, after an independent check of actual remaining fixture records.
 return advance(s,{control:{...s.control,archiveSeasonId:s.control.activeSeasonId,usedBytes:0,generation:s.control.generation+1},operation:{...op,status:'completed'}});
}
// In-memory atomic compare-and-swap simulator. It is not a real Firebase transaction,
// durable storage, or proof of cross-device authorization. Snapshot may be serialized in tests.
export function createArchiveLabStore(initial){
 let state=clone(initial),tail=Promise.resolve();
 return {
  snapshot:()=>clone(state),
  execute(command,actor,{fault}={}){
   const work=tail.then(()=>{
    if(fault==='before')throw Error('simulated-offline');
    const next=archiveLabTransition(state,command,actor);
    if(fault==='precommit')throw Error('simulated-rollback');
    state=next;
    if(fault==='aftercommit')throw Error('simulated-lost-ack');
    return clone(state);
   });
   tail=work.catch(()=>{});
   return work;
  }
 };
}
