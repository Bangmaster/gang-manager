// Synthetic lifecycle reference model. No real SDK, authentication, browser storage or app imports.
// A checkpoint represents trusted simulated durable state, not an import format or production proof.
import {encodeSnapshot,snapshotKey,buildCloseRecord,buildCancelRecord,recordBytes} from './seasonRecorder.mjs';
import {buildCommittedRecord,auditIntegration} from './seasonRecorderIntegrationLab.mjs';
import {persistRecord,STOP_BYTES,WARN_BYTES} from './seasonRecorderSafety.mjs';
export const LAB_META_BYTES=512*1024,LAB_OUTBOX_BYTES=512*1024,LAB_OUTBOX_COUNT=32,LAB_EVENT_COUNT=1000;
const copy=x=>JSON.parse(JSON.stringify(x));
const check=(v,m)=>{if(!v)throw Error('Lifecycle LAB: '+m);};
const id=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const time=x=>typeof x==='number'?x:Date.parse(x);
const key=r=>JSON.stringify([r.od,r.do,r.talia,r.karta]);
const equalRows=(a,b)=>JSON.stringify(a.map(key).sort())===JSON.stringify(b.map(key).sort());
const bytes=rs=>rs.reduce((n,r)=>n+recordBytes(r),0);
const accepted=new Set(['created','duplicate']);
const metaSize=s=>recordBytes({journal:s.journal,operations:s.operations,frozen:s.frozen});
const queueSize=s=>bytes(s.outbox.map(x=>x.record));
const budgetUsed=s=>s.control.usedBytes+queueSize(s)+metaSize(s);
function makeState({seasonId,seasonStart,data,enabled=true}){
 check(id(seasonId)&&Number.isSafeInteger(time(seasonStart))&&time(seasonStart)>0,'błędny sezon');
 const at=time(seasonStart);
 return {version:1,revision:0,seasonId,seasonStart:at,lastAt:at,collection:data?encodeSnapshot(data):null,active:null,headSequence:0,sourceComplete:true,journal:[],operations:[],frozen:[],outbox:[],records:[],control:{archiveSeasonId:seasonId,enabled,usedBytes:0},lastResult:null};
}
function view(s){
 const pending=s.outbox.filter(x=>x.record.seasonId===s.seasonId),journal=s.journal.filter(x=>x.seasonId===s.seasonId);
 const a=auditIntegration({seasonId:s.seasonId,seasonStart:s.seasonStart,now:s.lastAt,journal,headSequence:s.headSequence,sourceComplete:s.sourceComplete,records:s.records});
 // Even reverted actual edits make original eligibility unreliable; no inferred opportunities.
 if(journal.some(x=>x.phase==='closed'&&x.edited)){a.gaps.push({reason:'edited-round'});a.coverage='incomplete';a.usableForPriority=false;a.observed=[];a.observedRounds=0;}
 return {revision:s.revision,seasonId:s.seasonId,archiveSeasonId:s.control.archiveSeasonId,active:copy(s.active),headSequence:s.headSequence,journal:copy(journal),recordCount:s.records.length,recordBytes:s.control.usedBytes,outboxCount:s.outbox.length,pendingCurrent:pending.length,metadataBytes:metaSize(s),outboxBytes:queueSize(s),totalBytes:budgetUsed(s),warning:budgetUsed(s)>=WARN_BYTES,archiveRequired:s.control.archiveSeasonId!==s.seasonId,frozenSeasons:s.frozen.map(f=>({...f})),audit:a,lastResult:copy(s.lastResult)};
}
// This local serialized store models atomic domain state plus independent metadata, not a production transaction.
// Journal failure falls back to domain success with a sticky incomplete flag. In production that flag itself
// requires trusted durable evidence; a browser cannot promise this across a lost commit acknowledgement.
export function createLifecycleLab(initial){
 let s=makeState(initial),tail=Promise.resolve();
 const serial=fn=>{const p=tail.then(fn);tail=p.catch(()=>{});return p;};
 const reject=(reason,status='rejected')=>({domainStatus:status,recordStatus:'not-attempted',reason,revision:s.revision});
 function appendEvent(n,e,opId,edited,fault){
  n.headSequence++;
  if(fault==='journal-unavailable'||n.journal.length>=LAB_EVENT_COUNT){n.sourceComplete=false;return false;}
  const entry={...e,sequence:n.headSequence,opId,...(edited?{edited:true}:{})};
  n.journal.push(entry);
  if(metaSize(n)>LAB_META_BYTES){n.journal.pop();n.sourceComplete=false;return false;}
  return true;
 }
 function queue(n,record){
  if(n.outbox.some(x=>x.record.recordId===record.recordId))return 'conflict';
  const size=recordBytes(record);
  // Keep fixed metadata reserve and room for both copies while acknowledgement is uncertain.
  if(n.outbox.length>=LAB_OUTBOX_COUNT||queueSize(n)+size>LAB_OUTBOX_BYTES||n.control.usedBytes+queueSize(n)+size>STOP_BYTES-LAB_META_BYTES)return 'outbox-limit';
  n.outbox.push({record:copy(record),lastStatus:'pending'});
  return 'pending';
 }
 async function drain(n,{fault='none',limit=3}={}){
  const statuses=[];let attempted=0;
  // Old pending entries remain visible/frozen; do not retry into a new season.
  for(const item of [...n.outbox]){
   if(attempted>=limit)break;
   const r=item.record;
   if(r.seasonId!==n.seasonId){item.lastStatus='stale-season';continue;}
   attempted++;
   const store={transact:async fn=>{
    if(fault==='offline'||fault==='permission')throw Object.assign(Error('simulated'),{code:fault==='offline'?'unavailable':'permission-denied'});
    const next=copy(n.records);let used=n.control.usedBytes;
    const out=await fn({readControl:async()=>({seasonId:n.seasonId,seasonStart:n.seasonStart,...n.control}),readRecord:async id=>next.find(x=>x.recordId===id)??null,createRecord:(id,r)=>next.push(copy(r)),setUsedBytes:v=>{used=v;}});
    if(used+queueSize(n)>STOP_BYTES-LAB_META_BYTES)return {status:'limit'};
    n.records=next;n.control.usedBytes=used;
    if(fault==='lost-recorder-ack')throw Object.assign(Error('lost ack'),{code:'unavailable'});
    return out;
   }};
   const out=await persistRecord(store,r,{now:n.lastAt,maxAttempts:1,stopBytes:STOP_BYTES-LAB_META_BYTES});
   item.lastStatus=out.status;statuses.push({id:r.recordId,status:out.status});
   if(accepted.has(out.status))n.outbox=n.outbox.filter(x=>x!==item);
  }
  return statuses;
 }
 function seenEvent(n,eventId,phase){
  return n.journal.some(x=>x.seasonId===n.seasonId&&x.eventId===eventId&&x.phase===phase)||n.operations.some(x=>x.events?.some(e=>e.seasonId===n.seasonId&&e.eventId===eventId&&e.phase===phase));
 }
 function publication(n,receipt,at){
  check(receipt?.status==='committed'&&receipt.category==='ordinary'&&receipt.event?.phase==='published'&&receipt.event.seasonId===n.seasonId&&time(receipt.event.at)===at,'błędna publikacja');
  check(n.collection&&snapshotKey(encodeSnapshot(receipt.payload.before))===snapshotKey(n.collection),'zmieniona kolekcja');
  check(!seenEvent(n,receipt.event.eventId,'published'),'powtórzone ID rundy');
  const r=buildCommittedRecord(receipt);n.active={roundId:r.eventId,kind:r.kind,rows:copy(r.plans[r.selected]),confirmed:[],everConfirmed:false,edited:false};
  return {event:{seasonId:n.seasonId,eventId:r.eventId,phase:'published',at,kind:r.kind},record:r};
 }
 function terminal(n,at,cancel=false){
  const a=n.active;check(a,'brak aktywnej rundy');
  if(cancel)check(!a.everConfirmed&&!a.confirmed.length,'runda miała deklarację wysyłki');
  const args={seasonId:n.seasonId,roundId:a.roundId,at,kind:a.kind,finalRows:a.rows,confirmedSenders:a.confirmed};
  const r=cancel?buildCancelRecord(args):buildCloseRecord(args);
  n.active=null;return {event:{seasonId:n.seasonId,eventId:a.roundId,phase:r.phase,at,kind:a.kind},record:r,edited:a.edited};
 }
 async function dispatch(action){
  return serial(async()=>{
   if(!action||!id(action.opId))return reject('invalid-id');
   const prev=s.operations.find(x=>x.opId===action.opId);
   if(prev)return {domainStatus:'reconcile-required',recordStatus:'not-attempted',committedRevision:prev.revision,revision:s.revision};
   if(action.expectedRevision!==s.revision)return reject('stale-revision');
   const at=time(action.at);
   if(!Number.isSafeInteger(at)||at<s.lastAt||at>8640000000000000)return reject('invalid-time');
   if(action.type==='preview'||action.type==='noop'||action.type==='failed')return reject(action.type,'not-committed');
   if(action.fault==='before-domain')return reject('before-domain','not-committed');
   const n=copy(s),events=[];let roll=null;
   try{
    switch(action.type){
     case 'publish':check(!n.active,'runda aktywna');events.push(publication(n,action.receipt,at));break;
     case 'replace':events.push(terminal(n,at));events.push(publication(n,action.receipt,at));break;
     case 'close':events.push(terminal(n,at));break;
     case 'cancel':events.push(terminal(n,at,true));break;
     case 'confirm':{
      const a=n.active;check(a&&a.roundId===action.roundId&&a.rows.some(r=>r.od===action.sender)&&typeof action.value==='boolean','błędne potwierdzenie');
      if(a.confirmed.includes(action.sender)===action.value)return reject('no-change','not-committed');
      a.confirmed=action.value?[...a.confirmed,action.sender]:a.confirmed.filter(x=>x!==action.sender);a.everConfirmed=a.everConfirmed||action.value;break;
     }
     case 'edit':{
      const a=n.active;check(a&&a.roundId===action.roundId,'nieaktualna runda');
      const validated=buildCloseRecord({seasonId:n.seasonId,roundId:a.roundId,at,kind:a.kind,finalRows:action.rows,confirmedSenders:[]}).rows;
      if(equalRows(a.rows,validated))return reject('no-change','not-committed');
      const retained=new Set(validated.filter(r=>a.rows.some(old=>key(old)===key(r))).map(r=>r.od));
      a.rows=validated;a.confirmed=a.confirmed.filter(x=>retained.has(x));a.edited=true;break;
     }
     case 'scan':{
      check(action.receipt?.status==='committed'&&action.receipt.category==='ordinary'&&action.receipt.event?.phase==='scan'&&action.receipt.event.seasonId===n.seasonId&&time(action.receipt.event.at)===at,'błędny import');
      const r=buildCommittedRecord(action.receipt);
      if(n.collection&&snapshotKey(r.snapshot)===snapshotKey(n.collection))return reject('no-change','not-committed');
      check(!seenEvent(n,r.eventId,'scan'),'powtórzone ID skanu');
      n.collection=r.snapshot;events.push({event:{seasonId:n.seasonId,eventId:r.eventId,phase:'scan',at},record:r});break;
     }
     case 'event':break; // synthetic successful EVENT-only operation; ordinary collection unchanged.
     case 'rollover':
      check(id(action.newSeasonId)&&action.newSeasonId!==n.seasonId&&action.newSeasonId!==n.control.archiveSeasonId&&!n.journal.some(x=>x.seasonId===action.newSeasonId)&&!n.frozen.some(x=>x.seasonId===action.newSeasonId),'nieprawidłowy nowy sezon');
      if(n.active)events.push(terminal(n,at));
      roll=action.newSeasonId;break;
     default:throw Error('nieznana operacja');
    }
   }catch(e){return reject(String(e.message||e));}
   n.revision++;n.lastAt=at;
   // Metadata refers to actual simulated domain events, not successful recorder writes.
   const statuses=[];
   for(const e of events){
    const journalOk=appendEvent(n,e.event,action.opId,e.edited,action.fault);
    statuses.push({id:e.record.recordId,status:!journalOk?'journal-gap':action.fault==='capture-unavailable'||action.fault==='crash-after-domain'?'capture-gap':queue(n,e.record)});
   }
   if(n.operations.length<LAB_EVENT_COUNT){n.operations.push({opId:action.opId,revision:n.revision,events:events.map(e=>e.event)});if(metaSize(n)>LAB_META_BYTES){n.operations.pop();n.sourceComplete=false;}}
   else n.sourceComplete=false;
   // Domain rollover is committed BEFORE any recorder IO. Old closures cannot be written afterwards.
   if(roll){
    const frozen={seasonId:n.seasonId,seasonStart:n.seasonStart,end:at,headSequence:n.headSequence,sourceComplete:n.sourceComplete};
    n.frozen.push(frozen);let preserved=true;
    if(n.frozen.length>LAB_EVENT_COUNT||metaSize(n)>LAB_META_BYTES){n.frozen.pop();preserved=false;}
    n.seasonId=roll;n.seasonStart=at;n.collection=null;n.active=null;n.headSequence=0;n.sourceComplete=preserved;
   }
   s=n;
   if(action.fault==='crash-after-domain'||action.fault==='lost-domain-ack'){
    n.lastResult={domainStatus:'unknown',recordStatus:'reconcile-required',statuses,revision:n.revision};return copy(n.lastResult);
   }
   const flushed=events.length?await drain(n,{fault:action.fault,limit:3}):[];
   n.lastResult={domainStatus:'committed',recordStatus:statuses.length?'tracked':'out-of-scope',statuses,flushed,revision:n.revision};return copy(n.lastResult);
  });
 }
 // No auto retry loop. Recovery can run only an explicit bounded batch.
 function recover({fault='none'}={}){return serial(async()=>{const flushed=await drain(s,{fault,limit:3});s.lastResult={domainStatus:'unchanged',recordStatus:'recovery',flushed,revision:s.revision};return copy(s.lastResult);});}
 // Simulated restart round-trips the state, not localStorage, Firestore, or user-supplied JSON.
 function restart(){return serial(()=>{s=copy(s);return view(s);});}
 function auditFrozen(seasonId){
  const f=s.frozen.find(x=>x.seasonId===seasonId);
  if(!f)return {seasonId,coverage:'incomplete',usableForPriority:false,observed:[],gaps:[{reason:'missing-frozen-metadata'}]};
  const journal=s.journal.filter(x=>x.seasonId===seasonId),a=auditIntegration({...f,now:f.end,journal,records:s.records});
  if(journal.some(x=>x.phase==='closed'&&x.edited)){a.gaps.push({reason:'edited-round'});a.coverage='incomplete';}
  return {...a,usableForPriority:false,observed:[],historicalOnly:true};
 }
 return {dispatch,recover,restart,auditFrozen,inspect:()=>view(s),checkpoint:()=>copy(s),reconcile:opId=>{const op=s.operations.find(x=>x.opId===opId);return op?{status:'committed',revision:op.revision}:{status:'unknown'};}};
}
