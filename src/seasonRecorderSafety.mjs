// FAMILY RECORDER SAFETY v1. Storage-agnostic, no production IO.
import {buildRoundRecord,buildScanRecord,buildCloseRecord,buildCancelRecord,decodeSnapshot,recordBytes,recordDecision} from './seasonRecorder.mjs';
export const WARN_BYTES=8*1024*1024;
export const STOP_BYTES=10*1024*1024;
const check=(v,m)=>{if(!v)throw Error('Recorder safety: '+m);};
const id=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const time=x=>typeof x==='number'?x:typeof x==='string'?Date.parse(x):NaN;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const canon=x=>Array.isArray(x)?x.map(canon):plain(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const clone=x=>JSON.parse(JSON.stringify(x));
const kindOk=k=>['złote','diamentowe'].includes(k);
// Reject untrusted values before serializing; no silent undefined/NaN/Date coercion.
function jsonValue(v,depth=0){
 check(depth<=20,'zbyt głębokie dane');
 if(v===null||typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)))return;
 if(Array.isArray(v)){check(v.length<=2000,'zbyt długa tablica');for(const x of v)jsonValue(x,depth+1);return;}
 check(plain(v),'nieprawidłowa wartość JSON');
 for(const [k,x] of Object.entries(v)){check(!['__proto__','constructor','prototype'].includes(k),'niedozwolony klucz');jsonValue(x,depth+1);}
}
// Revalidate the full record, not only its identity; retain original snapshot quality metadata.
export function validateRecord(r){
 jsonValue(r);recordDecision(null,r);
 let out;
 if(r.phase==='published'){
  const data=decodeSnapshot(r.snapshot);
  out=buildRoundRecord({seasonId:r.seasonId,roundId:r.eventId,at:r.at,data,kind:r.kind,plans:r.plans,selected:r.selected,algorithmVersion:r.algorithmVersion,scope:r.scope,settings:r.settings});
  out.snapshot=clone(r.snapshot);
 }else if(r.phase==='scan'){
  out=buildScanRecord({seasonId:r.seasonId,scanId:r.eventId,at:r.at,data:decodeSnapshot(r.snapshot)});
  out.snapshot=clone(r.snapshot);
 }else if(r.phase==='cancelled'){
  out=buildCancelRecord({seasonId:r.seasonId,roundId:r.eventId,at:r.at,kind:r.kind,finalRows:r.rows,confirmedSenders:r.confirmedSenders});
 }else{
  out=buildCloseRecord({seasonId:r.seasonId,roundId:r.eventId,at:r.at,kind:r.kind,finalRows:r.rows,confirmedSenders:r.confirmedSenders});
 }
 check(same(out,r),'niekanoniczny lub zmieniony rekord');
 return out;
}
function seasonWindow({seasonId,seasonStart,now}){
 const start=time(seasonStart),end=time(now);
 check(id(seasonId)&&Number.isSafeInteger(start)&&start>0&&Number.isSafeInteger(end)&&end>=start,'nieprawidłowy sezon');
 return {seasonId,start,end};
}
function budget(warnBytes,stopBytes){
 check(int(warnBytes)&&int(stopBytes)&&warnBytes<stopBytes&&warnBytes<=WARN_BYTES&&stopBytes<=STOP_BYTES,'nieprawidłowy budżet');
}
const retryable=e=>['aborted','unavailable','deadline-exceeded'].includes(String(e?.code||'').replace(/^firestore\//,''));
// Atomic adapter contract: transact(callback) either commits all writes or none.
// readControl returns the authoritative active season and GLOBAL recorder payload usage.
// readRecord/get and createRecord/put refer only to recorder data; no main-document writes.
// The adapter must serialise concurrent transactions, or retry on conflicts itself.
// The caller supplies an already committed domain event, never a speculative preview.
export async function persistRecord(store,record,{now,maxAttempts=3,warnBytes=WARN_BYTES,stopBytes=STOP_BYTES,onRetry=async()=>{}}={}){
 let r;try{r=validateRecord(record);budget(warnBytes,stopBytes);check(int(maxAttempts)&&maxAttempts>=1&&maxAttempts<=3,'błędna liczba prób');check(Number.isSafeInteger(time(now)),'brak czasu');}catch(e){return {status:'invalid',reason:e.message,attempts:0};}
 const bytes=recordBytes(r);
 for(let attempt=1;attempt<=maxAttempts;attempt++){
  try{
   const result=await store.transact(async tx=>{
    const ctrl=await tx.readControl();
    const existing=await tx.readRecord(r.recordId);
    const decision=recordDecision(existing,r);
    if(decision==='duplicate')return {status:'duplicate'};
    if(decision==='conflict')return {status:'conflict'};
    if(!plain(ctrl)||!int(ctrl.usedBytes)||typeof ctrl.enabled!=='boolean')return {status:'control-unavailable'};
    if(!ctrl.enabled)return {status:'disabled'};
    let w;try{w=seasonWindow({seasonId:ctrl.seasonId,seasonStart:ctrl.seasonStart,now});}catch{return {status:'control-unavailable'};}
    if(r.seasonId!==w.seasonId||time(r.at)<w.start||time(r.at)>w.end)return {status:'stale-season'};
    // No new season may consume an unarchived season's ledger. Never reset usage here.
    if(!id(ctrl.archiveSeasonId))return {status:'control-unavailable'};
    if(ctrl.archiveSeasonId!==w.seasonId)return {status:'archive-required'};
    const next=ctrl.usedBytes+bytes;
    if(!Number.isSafeInteger(next)||next>stopBytes)return {status:'limit'};
    // All reads above; Firestore-style transactions must not read after writing.
    tx.createRecord(r.recordId,clone(r));
    tx.setUsedBytes(next);
    return {status:'created',usedBytes:next,warning:next>=warnBytes};
   });
   return {...result,attempts:attempt};
  }catch(e){
   if(!retryable(e)||attempt===maxAttempts)return {status:retryable(e)?'pending':'failed',reason:String(e?.code||'storage-error'),attempts:attempt};
   try{await onRetry(attempt);}catch{return {status:'pending',reason:'retry-interrupted',attempts:attempt};}
  }
 }
}
// A bounded, explicit season audit, not a reconstruction from a truncated history list.
// expectedRounds is an independently sourced list of committed ordinary publications for THIS season,
// with closure status and publication time. It must not be generated from recorder records.
// complete=true requires external proof that the manifest is exhaustive; default is false.
export function auditSeason({seasonId,seasonStart,now,records,expectedRounds=[],complete=false}){
 const w=seasonWindow({seasonId,seasonStart,now});
 check(Array.isArray(records)&&Array.isArray(expectedRounds)&&typeof complete==='boolean','błędny audyt');
 const byId=new Map(),invalid=[],conflicts=new Set(),gaps=[],observed=[];
 let ignoredOtherSeason=0;
 for(const raw of records){
  if(raw?.seasonId!==seasonId){ignoredOtherSeason++;continue;}
  let r;try{r=validateRecord(raw);check(time(r.at)>=w.start&&time(r.at)<=w.end,'zdarzenie poza sezonem');}catch{invalid.push(typeof raw?.recordId==='string'?raw.recordId:'unknown');continue;}
  if(byId.has(r.recordId)&&!same(byId.get(r.recordId),r))conflicts.add(r.recordId);
  else byId.set(r.recordId,r);
 }
 const published=new Map(),closed=new Map(),cancelled=new Map(),manifest=new Map();
 for(const r of byId.values()){if(conflicts.has(r.recordId))continue;if(r.phase==='published')published.set(r.eventId,r);if(r.phase==='closed')closed.set(r.eventId,r);if(r.phase==='cancelled')cancelled.set(r.eventId,r);}
 for(const e of expectedRounds){
  check(plain(e)&&e.seasonId===seasonId&&id(e.roundId)&&kindOk(e.kind)&&['open','closed','cancelled'].includes(e.status)&&time(e.at)>=w.start&&time(e.at)<=w.end&&!manifest.has(e.roundId),'błędny manifest sezonu');
  manifest.set(e.roundId,e);
 }
 const ordered=[...manifest.values()].sort((a,b)=>time(a.at)-time(b.at)||a.roundId.localeCompare(b.roundId));
 for(const e of ordered){
  const p=published.get(e.roundId),c=closed.get(e.roundId),x=cancelled.get(e.roundId);
  if(!p||p.kind!==e.kind||time(p.at)!==time(e.at)){gaps.push({roundId:e.roundId,kind:e.kind,reason:'missing-or-mismatched-publication'});continue;}
  if(e.status==='cancelled'){if(c||!x||x.kind!==p.kind||time(x.at)<time(p.at))gaps.push({roundId:e.roundId,kind:e.kind,reason:'missing-or-mismatched-cancellation'});continue;}
  if(x){gaps.push({roundId:e.roundId,kind:e.kind,reason:'unexpected-cancellation'});continue;}
  if(e.status==='open'){if(c)gaps.push({roundId:e.roundId,kind:e.kind,reason:'unexpected-closure'});continue;}
  if(!c||c.kind!==p.kind||time(c.at)<time(p.at)){gaps.push({roundId:e.roundId,kind:e.kind,reason:'missing-or-mismatched-closure'});continue;}
  // If the actual plan was edited after publication, original eligibility is not authoritative for it.
  const finalRows=c.rows.map(x=>JSON.stringify([x.od,x.do,x.talia,x.karta])).sort();
  const initial=p.plans[p.selected].map(x=>JSON.stringify([x.od,x.do,x.talia,x.karta])).sort();
  if(p.eligible===null||!same(finalRows,initial)){gaps.push({roundId:e.roundId,kind:e.kind,reason:p.eligible===null?'unknown-eligibility':'edited-plan'});continue;}
  const names=new Map(p.snapshot.members.map(x=>[x.nazwa,String(x.id)])),assigned=new Set(),declared=new Set();
  for(const row of c.rows){const pid=names.get(row.do);assigned.add(pid);if(c.confirmedSenders.includes(row.od))declared.add(pid);}
  const eligible=new Set(p.eligible);
  observed.push({roundId:e.roundId,kind:e.kind,at:p.at,eligible:[...eligible],assigned:[...assigned],declaredRecipients:[...declared],skipped:[...eligible].filter(x=>!assigned.has(x)),unconfirmedAssigned:[...assigned].filter(x=>!declared.has(x))});
 }
 for(const r of [...published.values(),...closed.values(),...cancelled.values()])if(!manifest.has(r.eventId))gaps.push({roundId:r.eventId,kind:r.kind,reason:'not-in-manifest',phase:r.phase});
 // Missing, conflicting or unknown evidence cannot become an actionable fairness signal.
 const coverage=complete&&!gaps.length&&!invalid.length&&!conflicts.size?'complete':'incomplete';
 return {seasonId,coverage,ignoredOtherSeason,invalid,conflicts:[...conflicts],gaps,observed,usableForPriority:coverage==='complete'};
}

// LIGHT MODE: offline export and exact read-back verification. No deletes or ledger reset here.
// Caller must supply the entire recorder inventory (excluding its control document),
// obtained from a consistent, frozen archive. A ledger match is necessary, not proof of
// historical completeness or authorisation to delete. Old data survives any export failure.
function archiveInventory({archiveSeasonId,activeSeasonId,usedBytes,records}){
 check(id(archiveSeasonId)&&id(activeSeasonId)&&archiveSeasonId!==activeSeasonId,'archiwizować można tylko zakończony sezon');
 check(int(usedBytes)&&usedBytes<=STOP_BYTES&&Array.isArray(records)&&records.length<=STOP_BYTES/100,'nieprawidłowy budżet archiwum');
 const ids=new Set(),rows=[];let total=0;
 for(const raw of records){
  const r=validateRecord(raw);
  check(r.seasonId===archiveSeasonId&&!ids.has(r.recordId),'obcy sezon lub powtórzony rekord archiwum');
  ids.add(r.recordId);total+=recordBytes(r);check(total<=STOP_BYTES,'przekroczony limit archiwum');rows.push(r);
 }
 check(total===usedBytes,'rozmiar inwentarza niezgodny z licznikiem');
 rows.sort((a,b)=>a.recordId<b.recordId?-1:a.recordId>b.recordId?1:0);
 return rows;
}
export function buildSeasonExport(input){
 const rows=archiveInventory(input),t=time(input.exportedAt);
 check(Number.isSafeInteger(t)&&t>0&&t<=8640000000000000&&rows.every(r=>time(r.at)<=t),'nieprawidłowa data eksportu');
 return {type:'family-season-recorder-export',version:1,seasonId:input.archiveSeasonId,exportedAt:new Date(t).toISOString(),recordCount:rows.length,payloadBytes:input.usedBytes,records:rows};
}
export function verifySeasonExport(jsonText,inventory){
 check(typeof jsonText==='string'&&jsonText.length<=STOP_BYTES*2+4096,'nieprawidłowy rozmiar pliku');
 const actual=JSON.parse(jsonText);
 check(plain(actual)&&actual.type==='family-season-recorder-export'&&actual.version===1,'nieobsługiwany eksport');
 const expected=buildSeasonExport({...inventory,exportedAt:actual.exportedAt});
 check(same(actual,expected),'plik nie odpowiada pełnemu inwentarzowi');
 return {verified:true,seasonId:expected.seasonId,recordCount:expected.recordCount,payloadBytes:expected.payloadBytes};
}
