// INTEGRATION CORE 1.0 — reference contract, synthetic data only.
// No app imports, Firebase SDK, storage bootstrap, UI, or production authentication.
// A trusted domain adapter must supply receipts AFTER commit; a boolean is not proof in production.
import {buildRoundRecord,buildScanRecord,buildCloseRecord,buildCancelRecord,recordDecision} from './seasonRecorder.mjs';
import {persistRecord,validateRecord,auditSeason} from './seasonRecorderSafety.mjs';
const check=(v,m)=>{if(!v)throw Error('Integration LAB: '+m);};
const id=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const time=x=>typeof x==='number'?x:typeof x==='string'?Date.parse(x):NaN;
const validTime=x=>Number.isSafeInteger(time(x))&&time(x)>0&&time(x)<=8640000000000000;
const kindOk=x=>['złote','diamentowe'].includes(x);
const phases=['published','closed','scan','cancelled'];
const saved=new Set(['created','duplicate']);
const LIMIT_EVENTS=1000; // lab bound, not a calendar-derived expectation
const normalizedRows=rows=>JSON.stringify(rows.map(r=>[r.od,r.do,r.talia,r.karta]).map(x=>JSON.stringify(x)).sort());
function metadata(e){
 check(e&&id(e.seasonId)&&id(e.eventId)&&validTime(e.at)&&phases.includes(e.phase),'błędne metadane zdarzenia');
 check(e.phase==='scan'?e.kind===undefined:kindOk(e.kind),'błędny rodzaj zdarzenia');
 return {seasonId:e.seasonId,eventId:e.eventId,phase:e.phase,at:time(e.at),...(e.phase==='scan'?{}:{kind:e.kind})};
}
export function buildCommittedRecord(receipt){
 check(receipt?.status==='committed'&&receipt.category==='ordinary','brak potwierdzonego zdarzenia zwykłego');
 const e=metadata(receipt.event),p=receipt.payload;
 check(p&&typeof p==='object','brak danych zdarzenia');
 if(e.phase==='published'){
  const r=buildRoundRecord({seasonId:e.seasonId,roundId:e.eventId,at:e.at,kind:e.kind,data:p.before,plans:p.plans,selected:p.selected,algorithmVersion:p.algorithmVersion,scope:p.scope??null,settings:p.settings??null});
  check(Array.isArray(p.committedRows)&&normalizedRows(p.committedRows)===normalizedRows(r.plans[r.selected]),'wybrany plan różny od zatwierdzonej rozpiski');
  return r;
 }
 if(e.phase==='scan')return buildScanRecord({seasonId:e.seasonId,scanId:e.eventId,at:e.at,data:p.after});
 if(e.phase==='closed')return buildCloseRecord({seasonId:e.seasonId,roundId:e.eventId,at:e.at,kind:e.kind,finalRows:p.finalRows,confirmedSenders:p.confirmedSenders});
 if(e.phase==='cancelled')return buildCancelRecord({seasonId:e.seasonId,roundId:e.eventId,at:e.at,kind:e.kind,finalRows:p.finalRows,confirmedSenders:p.confirmedSenders});
 throw Error('Integration LAB: nieobsługiwana faza');
}
// Deliberately separate result from ordinary domain operation. Never invoke domain writes,
// throw a recorder error into the domain result, or reconstruct a committed event from a new UI snapshot.
export async function integrateCommittedEvent({receipt,store,now}={}){
 const domainStatus=receipt?.status??'unknown';
 if(domainStatus!=='committed')return {domainStatus,recordStatus:'not-attempted',needsReview:domainStatus==='unknown'};
 if(receipt.category==='event')return {domainStatus,recordStatus:'out-of-scope',needsReview:false};
 let record;
 try{record=buildCommittedRecord(receipt);}catch(e){return {domainStatus,recordStatus:'invalid',needsReview:true,reason:e.message};}
 try{
  const result=await persistRecord(store,record,{now,maxAttempts:3});
  return {domainStatus,recordId:record.recordId,recordStatus:result.status,needsReview:!saved.has(result.status),attempts:result.attempts};
 }catch{return {domainStatus,recordId:record.recordId,recordStatus:'failed',needsReview:true};}
}
// Independent journal of actual committed ordinary events. It must NOT be generated from records.
// A trusted source must provide the exhaustive season-start journal and independently read head.
// sourceComplete is an explicit contract, NOT proof from an untrusted client or the last 50 rounds.
// No assumed daily schedule; days without a publication are not gaps.
// Cancelled rounds require independent publication and cancellation evidence, never count as missed chances.
export function auditIntegration({seasonId,seasonStart,now,journal,headSequence,sourceComplete=false,records}={}){
 const gaps=[];
 const bad=reason=>({seasonId,coverage:'incomplete',usableForPriority:false,observed:[],gaps:[{reason}]});
 if(!id(seasonId)||!validTime(seasonStart)||!validTime(now)||time(now)<time(seasonStart)||!Array.isArray(journal)||!Array.isArray(records)||!Number.isSafeInteger(headSequence)||headSequence<0||headSequence>LIMIT_EVENTS||journal.length>LIMIT_EVENTS)return bad('invalid-source');
 if(sourceComplete!==true)gaps.push({reason:'unproven-source'});
 if(journal.length!==headSequence)gaps.push({reason:'journal-count'});
 const expected=new Map(),rounds=new Map(),seenSeq=new Set();
 const key=e=>JSON.stringify([e.eventId,e.phase]);
 for(const raw of journal){
  let e;
  try{
   e=metadata(raw);
   check(e.seasonId===seasonId&&e.at>=time(seasonStart)&&e.at<=time(now),'obcy sezon lub czas');
   check(Number.isSafeInteger(raw.sequence)&&raw.sequence>=1&&raw.sequence<=headSequence&&!seenSeq.has(raw.sequence),'błędna sekwencja');
   check(!expected.has(key(e)),'powtórzone zdarzenie');
  }catch{gaps.push({reason:'invalid-journal-entry'});continue;}
  if(raw.edited!==undefined&&(typeof raw.edited!=='boolean'||!['closed','cancelled'].includes(e.phase)))gaps.push({reason:'invalid-edit-marker',eventId:e.eventId});
  if(raw.edited===true&&e.phase==='closed')gaps.push({reason:'edited-round',eventId:e.eventId});
  seenSeq.add(raw.sequence);expected.set(key(e),{...e,sequence:raw.sequence});
 }
 if(seenSeq.size!==headSequence)gaps.push({reason:'journal-sequence'});
 const ordered=[...expected.values()].sort((a,b)=>a.sequence-b.sequence);
 let activeRound=null,lastAt=time(seasonStart);
 for(const e of ordered){
  if(e.at<lastAt)gaps.push({reason:'nonmonotonic-journal-time',eventId:e.eventId});
  lastAt=e.at;
  if(e.phase==='scan')continue;
  const prev=rounds.get(e.eventId);
  if(e.phase==='published'){
   if(prev){gaps.push({reason:'duplicate-publication',eventId:e.eventId});continue;}
   if(activeRound!==null)gaps.push({reason:'overlapping-rounds',eventId:e.eventId});
   activeRound=e.eventId;
   rounds.set(e.eventId,{seasonId,roundId:e.eventId,kind:e.kind,at:e.at,status:'open'});
  }else if(!prev||prev.status!=='open'||prev.kind!==e.kind||e.at<prev.at||activeRound!==e.eventId){
   gaps.push({reason:'invalid-lifecycle',eventId:e.eventId});
  }else {prev.status=e.phase==='closed'?'closed':'cancelled';activeRound=null;}
 }
 const actual=new Map(),valid=[];
 for(const raw of records){
  if(raw?.seasonId!==seasonId)continue;
  let r;
  try{r=validateRecord(raw);}catch{gaps.push({reason:'invalid-record'});continue;}
  const k=key({eventId:r.eventId,phase:r.phase}),prior=actual.get(k);
  if(prior){
   if(recordDecision(prior,r)!=='duplicate')gaps.push({reason:'record-conflict',eventId:r.eventId});
   continue;
  }
  actual.set(k,r);valid.push(r);
  const e=expected.get(k);
  if(!e||time(r.at)!==e.at||r.kind!==e.kind)gaps.push({reason:'unexpected-or-mismatched-record',eventId:r.eventId,phase:r.phase});
 }
 for(const [k,e] of expected)if(!actual.has(k))gaps.push({reason:'missing-record',eventId:e.eventId,phase:e.phase});
 let audit;
 try{audit=auditSeason({seasonId,seasonStart,now,records:valid,expectedRounds:[...rounds.values()],complete:gaps.length===0});}
 catch{return bad('audit-error');}
 const allGaps=[...gaps,...audit.gaps];
 const complete=allGaps.length===0&&audit.coverage==='complete';
 return {seasonId,coverage:complete?'complete':'incomplete',usableForPriority:complete&&audit.observed.length>0,observed:complete?audit.observed:[],gaps:allGaps,expectedEvents:expected.size,observedRounds:complete?audit.observed.length:0};
}
