// Emulator-only canonical commands. No arbitrary field patch or full snapshot input.
import {createHash,randomBytes} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {Timestamp,FieldValue} from 'firebase-admin/firestore';
import {projectCollectionCore,rosterLinks} from './collection-projection.mjs';
import {projectExchangeCore} from './exchange-projection.mjs';
import {validateManifest,requireCoreDocument,planCoreCommit,readCoreViews,DEFAULT_CORE_VIEWS} from './secure-core.mjs';
import {requireOperation} from './permissions.mjs';
const fail=code=>{throw Error(code);};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
const str=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const id=x=>str(x)||Number.isSafeInteger(x);
const safeName=x=>str(x)&&!['__proto__','constructor','prototype'].includes(x);
const norm=x=>x.toLowerCase().replace(/ą/g,'a').replace(/ć/g,'c').replace(/ę/g,'e').replace(/ł/g,'l').replace(/ń/g,'n').replace(/ó/g,'o').replace(/ś/g,'s').replace(/[źż]/g,'z').trim();
const same=(a,b)=>isDeepStrictEqual(a,b);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fields={confirm:['type','requestId','expectedRevision','roundId','roundVersion','memberId','value','eventEpoch'],card:['type','requestId','expectedRevision','collection','memberId','deckId','cardName','field','value','eventEpoch']};
export function validateCoreCommand(x){
 if(!plain(x)||!own(fields,x.type)||!exact(x,fields[x.type])||typeof x.requestId!=='string'||!/^[A-Za-z0-9_-]{16,80}$/.test(x.requestId)||!Number.isSafeInteger(x.expectedRevision)||x.expectedRevision<1||!id(x.memberId)||!(x.eventEpoch===null||str(x.eventEpoch)))fail('invalid-command');
 if(x.type==='confirm'){
  if(!id(x.roundId)||!Number.isSafeInteger(x.roundVersion)||x.roundVersion<0||typeof x.value!=='boolean')fail('invalid-command');
 }else if(!['main','event'].includes(x.collection)||!id(x.deckId)||!str(x.cardName)||!['owned','duplicate'].includes(x.field)||!(x.value===null||typeof x.value==='boolean'))fail('invalid-command');
 return Object.fromEntries(fields[x.type].map(k=>[k,x[k]]));
}
function collectionViews(s){
 const p=projectCollectionCore(s.collections,s.event);
 return {collections:p.core,event:{present:p.eventCore!==null,...(p.eventCore||{})}};
}
function roundViews(s){
 const p=projectExchangeCore(own(s.round,'aktywnaWymiana')?s.round.aktywnaWymiana:null,null);
 return {round:{present:own(s.round,'aktywnaWymiana'),active:p.active},roundAudit:{audit:p.activeAudit}};
}
function requireEpoch(s,event,epoch){
 // Do not infer an epoch for historical data lacking an explicit epoch.
 if(event){if(!s.event||!str(s.event.eventEpoch)||s.event.eventEpoch!==epoch)fail('stale-event');}
 else if(epoch!==null)fail('invalid-command');
}
function cardKey(p,t,k){return p.id+'_'+t.id+'_'+k.nazwa;}
function one(rows,predicate,error){const found=rows.filter(predicate);if(found.length!==1)fail(error);return found[0];}
function cardDomain(s,event){
 return event?{name:'event',decks:s.event.talieEvent,owned:'posiadaneEvent',dup:'duplikatyEvent'}:{name:'collections',decks:s.collections.talie,owned:'posiadane',dup:'duplikaty'};
}
function setFlag(map,key,value){const next={...map};if(value===null)delete next[key];else next[key]=value;return next;}
function nextCard(s,input){
 const event=input.collection==='event';requireEpoch(s,event,input.eventEpoch);
 const d=cardDomain(s,event),p=one(s.collections.czlonkowie,x=>x.id===input.memberId,'unknown-member'),t=one(d.decks,x=>x.id===input.deckId,'unknown-deck'),k=one(t.karty,x=>x.nazwa===input.cardName,'unknown-card'),key=cardKey(p,t,k),old=s[d.name];
 let next={...old};
 if(input.field==='owned'){
  next[d.owned]=setFlag(old[d.owned],key,input.value);
  if(input.value!==true&&old[d.dup][key]===true)next[d.dup]=setFlag(old[d.dup],key,null);
 }else{
  if(input.value===true&&old[d.owned][key]!==true)fail('duplicate-without-card');
  next[d.dup]=setFlag(old[d.dup],key,input.value);
 }
 return {...s,[d.name]:next};
}
function nextConfirmation(s,input,actor,logId,stamp){
 const r=s.round.aktywnaWymiana;
 if(!r||!own(r,'idRozpiski')||!own(r,'wersjaRozpiski')||r.idRozpiski!==input.roundId||r.wersjaRozpiski!==input.roundVersion)fail('stale-round');
 const event=r.typWymiany==='event';requireEpoch(s,event,input.eventEpoch);
 const sender=one(s.collections.czlonkowie,x=>x.id===input.memberId,'unknown-member');
 if(!safeName(sender.nazwa))fail('identity-review');
 const links=rosterLinks(s.collections.czlonkowie,s.bindings.bindings);
 if(!same(links,s.bindings.links))fail('invalid-roster-link');
 const bound=links.find(x=>x.uid===actor.uid);
 if(bound&&!s.bindings.bindings.some(x=>x.uid===actor.uid&&x.accountNick===actor.nick))fail('invalid-roster-link');
 const self=bound?.legacyId===sender.id;
 requireOperation(actor,self?'exchange.confirm.self':'exchange.confirm.other',self?actor.uid:undefined);
 if(r.wymiany.some(w=>norm(w.od)===norm(sender.nazwa)&&w.od!==sender.nazwa)||Object.keys(r.potwierdzone||{}).some(k=>norm(k)===norm(sender.nazwa)&&k!==sender.nazwa)||Object.keys(r.potwierdzoneTs||{}).some(k=>norm(k)===norm(sender.nazwa)&&k!==sender.nazwa))fail('identity-review');
 const positions=r.wymiany.filter(w=>w.od===sender.nazwa);
 if(!positions.length)fail('sender-not-in-round');
 if(positions.length>200)fail('projection-size-review');
 const before=r.potwierdzone?.[sender.nazwa]===true;
 if(before===input.value)return {sources:s,self,backup:false};
 if(own(r.logiPotwierdzen||{},logId))fail('command-conflict');
 const next={...s,round:{...s.round,aktywnaWymiana:{...r,potwierdzone:{...r.potwierdzone,[sender.nazwa]:input.value},potwierdzoneTs:{...r.potwierdzoneTs,[sender.nazwa]:stamp},logiPotwierdzen:{...r.logiPotwierdzen,[logId]:{typ:input.value?'potwierdzenie':'cofniecie',kto:actor.nick,nick:sender.nazwa,czas:stamp,przed:before,po:input.value}}}}};
 // Undo never rolls back ownership: the game may already have delivered a card.
 if(input.value){
  const d=cardDomain(s,event),owned={...s[d.name][d.owned]};
  for(const w of positions){
   const p=one(s.collections.czlonkowie,x=>x.nazwa===w.do,'recipient-review');
   if(p.id===sender.id)fail('recipient-review');
   const t=one(d.decks,x=>x.nazwa===w.talia,'catalog-review');
   const k=one(t.karty,x=>x.nazwa===w.karta,'catalog-review');
   if(k.typ!==(r.typWymiany==='złote'?'złota':'diamentowa'))fail('catalog-review');
   owned[cardKey(p,t,k)]=true;
  }
  next[d.name]={...s[d.name],[d.owned]:owned};
 }
 return {sources:next,self,backup:input.value&&self};
}
// Read-only reconciliation for the original verified actor. Absence is not a failure verdict.
export async function readCoreCommandOutcome(tx,db,actor,input){
 const ledger=db.doc('labCoreCommandLedger/'+hash([actor.uid,input.requestId]));
 const snapshot=await tx.get(ledger);
 if(!snapshot.exists)return {status:'unknown'};
 return storedOutcome(snapshot.data(),actor,input);
}
function storedOutcome(previous,actor,input){
 if(!previous||previous.actorUid!==actor.uid||previous.actorVersion!==actor.version||previous.actorRole!==actor.role||!same(previous.input,input))fail('command-conflict');
 const result=previous.result;
 if(exact(result,['status'])&&result.status==='cancelled')return {status:'cancelled'};
 if(!exact(result,['status','revision'])||!['committed','unchanged'].includes(result.status)||!Number.isSafeInteger(result.revision)||result.revision!==input.expectedRevision+(result.status==='committed'?1:0))fail('core-unavailable');
 return {status:result.status,revision:result.revision};
}
const ledgerRef=(db,actor,input)=>db.doc('labCoreCommandLedger/'+hash([actor.uid,input.requestId]));
const admissionRef=(db,actor)=>db.doc('labCoreCommandAdmission/'+hash([actor.uid]));
// Revalidate the whole canonical command on admission and again before execution.
async function prepareCommand(tx,db,actor,input,now){
 if(input.type==='card')requireOperation(actor,input.collection==='event'?'event.edit':'collections.edit');
 const manifest=validateManifest((await tx.get(db.doc('labSecureCoreControl/current'))).data());
 if(manifest.revision!==input.expectedRevision)fail('stale-core');
 const domains=input.type==='confirm'?['collections','event','round','bindings']:['collections','event'];
 const sources={};
 for(const d of domains)sources[d]=requireCoreDocument((await tx.get(db.doc('labSecureCoreSource/'+d))).data(),manifest.versions[d]);
 const views={...collectionViews(sources),...(input.type==='confirm'?roundViews(sources):{})};
 const viewDomain={collections:'collections',event:'event',round:'round',roundAudit:'round'};
 for(const [name,value] of Object.entries(views)){
  const current=requireCoreDocument((await tx.get(db.doc('labSecureCoreView/'+name))).data(),manifest.versions[viewDomain[name]]);
  if(!same(current,value))fail('core-unavailable');
 }
 const logId=hash([actor.uid,input.requestId]),stamp=Timestamp.fromMillis(now());
 const proposed=input.type==='confirm'?nextConfirmation(sources,input,actor,logId,stamp):{sources:nextCard(sources,input),backup:false};
 const nextViews={...collectionViews(proposed.sources),...(input.type==='confirm'?roundViews(proposed.sources):{})};
 // Both maps contain the same scoped domains; untouched domains are absent from both.
 if(!same(Object.keys(sources),Object.keys(proposed.sources)))fail('core-unavailable');
 const plan=planCoreCommit({manifest,sources},{sources:proposed.sources,views:nextViews});
 const result={status:plan.writes.length?'committed':'unchanged',revision:plan.manifest.revision};
 return {manifest,proposed,plan,result,logId};
}
export async function executeCoreCommand(tx,db,actor,input,now){
 const ledger=ledgerRef(db,actor,input);
 if(input.type==='card')requireOperation(actor,input.collection==='event'?'event.edit':'collections.edit');
 const historical=await readCoreCommandOutcome(tx,db,actor,input);
 if(historical.status==='cancelled')fail('command-cancelled');
 if(historical.status!=='unknown')return {...historical,replayed:true};
 const {manifest,proposed,plan,result,logId}=await prepareCommand(tx,db,actor,input,now);
 for(const w of plan.writes)tx.set(db.doc(w.path),w.data);
 if(plan.writes.length){
  tx.create(db.doc('labCoreCommandAudit/'+logId),{actorUid:actor.uid,actorRole:actor.role,actorVersion:actor.version,input,result,createdAt:FieldValue.serverTimestamp()});
  // Intent, not a backup. Actual pre-change snapshot/retention is a separate production blocker.
  if(proposed.backup)tx.create(db.doc('labCoreBackupIntents/'+logId),{actorUid:actor.uid,fromRevision:manifest.revision,toRevision:result.revision,roundId:input.roundId,createdAt:FieldValue.serverTimestamp()});
 }
 tx.create(ledger,{actorUid:actor.uid,actorRole:actor.role,actorVersion:actor.version,input,result,createdAt:FieldValue.serverTimestamp()});
 return {...result,replayed:false};
}

 // Emulator only. One server-owned pending slot per authenticated UID.
 // Cancellation shares the execution ledger. Bounded mode additionally retires sequences.
function admissionScope(actor){return {uid:actor.uid,role:actor.role,version:actor.version,nick:actor.nick};}
async function readAdmission(tx,db,actor){
 const ref=admissionRef(db,actor),snapshot=await tx.get(ref);
 if(!snapshot.exists)return {ref,record:null};
 const record=snapshot.data();
 if(!exact(record,['actor','input'])||!exact(record.actor,['uid','role','version','nick'])||record.actor.uid!==actor.uid||
 !['admin','deputy','member'].includes(record.actor.role)||!Number.isSafeInteger(record.actor.version)||record.actor.version<1||!str(record.actor.nick))fail('admission-corrupt');
 const input=validateCoreCommand(record.input);
 if(!same(input,record.input))fail('admission-corrupt');
 return {ref,record};
}
function requireAdmission(record,actor,input){
 if(!record)fail('admission-required');
 if(!same(record.actor,admissionScope(actor)))fail('admission-quarantined');
 if(!same(record.input,input))fail('pending-exists');
}

 // Opt-in laboratory generation fence. The legacy fixture is not a production route.
 // Every admitted request in this mode binds a server namespace, monotonic sequence,
 // verified actor scope and exact canonical intent. A closed sequence is never reused.
export const FENCE_RETAIN=8;
const fenceRef=(db,actor)=>db.doc('labCoreCommandFence/'+hash([actor.uid]));
const namespacePattern=/^[A-Za-z0-9_-]{22}$/;
const fencePrefix='F_';
function parseFenceId(requestId){
 const match=/^F_([A-Za-z0-9_-]{22})_([0-9a-z]{1,11})_([A-Za-z0-9_-]{43})$/.exec(requestId);
 if(!match)return null;
 const sequence=parseInt(match[2],36);
 if(!Number.isSafeInteger(sequence)||sequence<1||sequence.toString(36)!==match[2])return null;
 return {namespace:match[1],sequence};
}
export function makeFencedRequestId(offer,actor,input){
 if(!offer||!namespacePattern.test(offer.namespace)||!Number.isSafeInteger(offer.sequence)||offer.sequence<1||offer.sequence>=Number.MAX_SAFE_INTEGER)fail('fence-exhausted');
 const {requestId,...intent}=validateCoreCommand(input);
 const fingerprint=createHash('sha256').update(JSON.stringify([offer.namespace,offer.sequence,admissionScope(actor),intent])).digest('base64url');
 return fencePrefix+offer.namespace+'_'+offer.sequence.toString(36)+'_'+fingerprint;
}
async function readFence(tx,db,actor){
 const ref=fenceRef(db,actor),snapshot=await tx.get(ref);
 if(!snapshot.exists)return {ref,state:null};
 const state=snapshot.data();
 if(!exact(state,['namespace','next','recent'])||typeof state.namespace!=='string'||!namespacePattern.test(state.namespace)||
 !Number.isSafeInteger(state.next)||state.next<1||!Array.isArray(state.recent)||state.recent.length!==Math.min(FENCE_RETAIN,state.next-1))fail('fence-corrupt');
 for(const [i,id] of state.recent.entries()){
  const p=typeof id==='string'?parseFenceId(id):null;
  if(!p||p.namespace!==state.namespace||p.sequence!==state.next-state.recent.length+i)fail('fence-corrupt');
 }
 return {ref,state};
}
function classifyFence(state,requestId){
 if(!state){
  if(requestId.startsWith(fencePrefix))fail('fence-required');
  return 'legacy';
 }
 const parsed=parseFenceId(requestId);
 if(!parsed||parsed.namespace!==state.namespace)fail('fence-generation');
 if(parsed.sequence>state.next)fail('fence-future');
 if(parsed.sequence<state.next)return state.recent.includes(requestId)?'historical':'retired';
 if(state.next>=Number.MAX_SAFE_INTEGER)fail('fence-exhausted');
 return 'current';
}
function currentFence(state,actor,input){
 const kind=classifyFence(state,input.requestId);
 if(kind==='historical'||kind==='retired')fail('command-retired');
 if(kind==='current'&&makeFencedRequestId({namespace:state.namespace,sequence:state.next},actor,input)!==input.requestId)fail('command-conflict');
 return kind;
}
function validateFenceSlot(state,record){
 if(state&&record&&currentFence(state,record.actor,record.input)!=='current')fail('fence-corrupt');
}
function fenceOffer(state,record){
 if(!state)return {status:'unprovisioned'};
 validateFenceSlot(state,record);
 if(record)return {status:'pending',requestId:record.input.requestId};
 if(state.next>=Number.MAX_SAFE_INTEGER)return {status:'exhausted'};
 return {status:'ready',namespace:state.namespace,sequence:state.next};
}
export async function inspectCoreFence(tx,db,actor){
 const {state}=await readFence(tx,db,actor);
 const {record}=await readAdmission(tx,db,actor);
 return fenceOffer(state,record);
}
// Explicit synthetic bootstrap, never a recovery fallback, never resets an existing fence.
export async function provisionCoreFence(tx,db,actor){
 const {ref,state}=await readFence(tx,db,actor);
 const {record}=await readAdmission(tx,db,actor);
 if(state)return fenceOffer(state,record);
 if(record)fail('pending-exists');
 const fresh={namespace:randomBytes(16).toString('base64url'),next:1,recent:[]};
 tx.create(ref,fresh);
 return fenceOffer(fresh,null);
}
function historicalRecord(row,actor,requestId){
 const input=validateCoreCommand(row?.input);
 if(row.actorUid!==actor.uid||input.requestId!==requestId||
 !['admin','deputy','member'].includes(row.actorRole)||!Number.isSafeInteger(row.actorVersion)||row.actorVersion<1)fail('core-unavailable');
 const original={uid:actor.uid,role:row.actorRole,version:row.actorVersion};
 return storedOutcome(row,original,input);
}
async function releaseAdmission(tx,db,actor,slotRef,fence,record){
 const {ref,state}=fence;
 if(state){
  validateFenceSlot(state,record);
  const recent=[...state.recent,record.input.requestId];
  if(recent.length>FENCE_RETAIN){
   const oldest=recent.shift(),oldRef=ledgerRef(db,actor,{requestId:oldest}),old=await tx.get(oldRef);
   if(!old.exists)fail('fence-corrupt');
   historicalRecord(old.data(),actor,oldest);
   tx.delete(oldRef);
  }
  tx.set(ref,{namespace:state.namespace,next:state.next+1,recent});
 }
 tx.delete(slotRef);
}
export async function inspectCoreCommandOutcome(tx,db,actor,input){
 const {state}=await readFence(tx,db,actor);
 const outcome=await readCoreCommandOutcome(tx,db,actor,input);
 const p=parseFenceId(input.requestId);
 if(outcome.status==='unknown'&&state&&p?.namespace===state.namespace&&p.sequence<state.next)return {status:'retired'};
 return outcome;
}
export async function assertNoCoreAdmission(tx,db,actor,input){
 // Legacy direct callable remains regression-fixture only, never expose as transport.
 if((await readFence(tx,db,actor)).state)fail('fence-admission-required');
 if(input.requestId.startsWith(fencePrefix))fail('fence-required');
 if((await readAdmission(tx,db,actor)).record)fail('pending-exists');
}
export async function reserveCoreAdmission(tx,db,actor,input,now){
 const {state}=await readFence(tx,db,actor);
 const {ref,record}=await readAdmission(tx,db,actor);
 validateFenceSlot(state,record);
 if(record){
  requireAdmission(record,actor,input);
  currentFence(state,actor,input);
  if((await readCoreCommandOutcome(tx,db,actor,input)).status==='cancelled')fail('command-cancelled');
  return {status:'reserved',requestId:input.requestId};
 }
 currentFence(state,actor,input);
 const outcome=await readCoreCommandOutcome(tx,db,actor,input);
 if(outcome.status==='cancelled')fail('command-cancelled');
 if(outcome.status!=='unknown')fail('command-already-recorded');
 await prepareCommand(tx,db,actor,input,now);
 tx.create(ref,{actor:admissionScope(actor),input});
 return {status:'reserved',requestId:input.requestId};
}
export async function inspectCoreAdmission(tx,db,actor){
 const {state}=await readFence(tx,db,actor);
 const {record}=await readAdmission(tx,db,actor);
 validateFenceSlot(state,record);
 if(!record)return {status:'empty'};
 if(!same(record.actor,admissionScope(actor)))return {status:'quarantined'};
 const outcome=await readCoreCommandOutcome(tx,db,actor,record.input);
 return {...outcome,input:record.input};
}
export async function executeAdmittedCoreCommand(tx,db,actor,input,now){
 const {state}=await readFence(tx,db,actor);
 const {record}=await readAdmission(tx,db,actor);
 validateFenceSlot(state,record);
 if(!record&&state)currentFence(state,actor,input);
 requireAdmission(record,actor,input);
 currentFence(state,actor,input);
 return executeCoreCommand(tx,db,actor,input,now);
}
export async function acknowledgeCoreAdmission(tx,db,actor,input){
 const fence=await readFence(tx,db,actor),{state}=fence;
 const {ref,record}=await readAdmission(tx,db,actor);
 validateFenceSlot(state,record);
 const kind=classifyFence(state,input.requestId);
 if(kind==='retired')fail('command-retired');
 if(kind==='current'){
  requireAdmission(record,actor,input);
  currentFence(state,actor,input);
 }else if(record?.input.requestId===input.requestId)requireAdmission(record,actor,input);
 const outcome=await readCoreCommandOutcome(tx,db,actor,input);
 if(outcome.status==='unknown')fail('outcome-unresolved');
 // Exact retry after lost acknowledgment cannot delete a newer slot.
 if(record?.input.requestId===input.requestId)await releaseAdmission(tx,db,actor,ref,fence,record);
 return outcome;
}
// Cancel even before a delayed reservation arrives. Never undo a committed command.
export async function cancelCoreAdmission(tx,db,actor,input){
 const {state}=await readFence(tx,db,actor);
 const {ref,record}=await readAdmission(tx,db,actor);
 validateFenceSlot(state,record);
 const kind=classifyFence(state,input.requestId);
 if(kind==='retired')fail('command-retired');
 if(record?.input.requestId===input.requestId)requireAdmission(record,actor,input);
 if(kind==='current')currentFence(state,actor,input);
 const outcome=await readCoreCommandOutcome(tx,db,actor,input);
 if(outcome.status!=='unknown'){
  if(kind==='current'&&!record)fail('fence-corrupt');
  return outcome;
 }
 if(kind==='historical')fail('fence-corrupt');
 if(record)requireAdmission(record,actor,input);
 const result={status:'cancelled'};
 // In bounded mode cancellation before reservation still occupies this sequence.
 // No further marker can be created until authoritative acknowledgment advances it.
 if(state&&!record)tx.create(ref,{actor:admissionScope(actor),input});
 tx.create(ledgerRef(db,actor,input),{actorUid:actor.uid,actorRole:actor.role,actorVersion:actor.version,input,result,createdAt:FieldValue.serverTimestamp()});
 return result;
}
// Recovery is intentionally not an execution path. The current authenticated UID
// identifies the slot, the original scope is taken from the server, not the client.
// A changed scope sees only status/request ID, never the former command payload.
export async function recoverCoreAdmission(tx,db,actor,{action,requestId}){
 if(!['inspect','cancel','acknowledge'].includes(action)||
 !(requestId===null||typeof requestId==='string'&&/^[A-Za-z0-9_-]{16,80}$/.test(requestId))||
 (action!=='inspect'&&requestId===null))fail('invalid-command');
 const fence=await readFence(tx,db,actor),{state}=fence;
 const {ref,record}=await readAdmission(tx,db,actor);
 validateFenceSlot(state,record);
 if(record&&(requestId===null||record.input.requestId===requestId)){
  const input=record.input,original=record.actor;
  const outcome=await readCoreCommandOutcome(tx,db,original,input);
  if(action==='inspect')return {status:outcome.status,requestId:input.requestId};
  if(action==='cancel'){
   if(outcome.status==='unknown'){
    tx.create(ledgerRef(db,original,input),{actorUid:original.uid,actorRole:original.role,actorVersion:original.version,input,result:{status:'cancelled'},createdAt:FieldValue.serverTimestamp()});
    return {status:'cancelled',requestId:input.requestId};
   }
   return {status:outcome.status,requestId:input.requestId};
  }
  if(outcome.status==='unknown')fail('outcome-unresolved');
  await releaseAdmission(tx,db,actor,ref,fence,record);
  return {status:outcome.status,requestId:input.requestId};
 }
 // Historical retry after release: verify the exact server record within own UID.
 if(requestId===null)return {status:'empty'};
 const ledger=await tx.get(ledgerRef(db,actor,{requestId}));
 const p=parseFenceId(requestId);
 if(!ledger.exists){
  if(state&&p?.namespace===state.namespace&&p.sequence<state.next)return {status:'retired',requestId};
  return {status:'unknown',requestId};
 }
 if(state&&p?.namespace===state.namespace&&p.sequence>=state.next)fail('fence-corrupt');
 const outcome=historicalRecord(ledger.data(),actor,requestId);
 return {status:outcome.status,requestId};
}

// BROWSER RECONCILIATION 1.5B. Laboratory service only; no route or local unlock.
// All reads share the caller's current-membership transaction. A proof is a
// snapshot, not an offer, a lease, a write permission, or a retry instruction.
export function validateCoreProofRequest(body){
 if(!exact(body,['requestId','input'])||
 !(body.requestId===null||typeof body.requestId==='string'&&parseFenceId(body.requestId))||
 (body.requestId===null&&body.input!==null))fail('invalid-command');
 const input=body.input===null?null:validateCoreCommand(body.input);
 if(input&&input.requestId!==body.requestId)fail('invalid-command');
 return {requestId:body.requestId,input};
}
export async function readCoreServerProof(tx,db,actor,body){
 const {requestId:requested,input}=validateCoreProofRequest(body);
 const {state}=await readFence(tx,db,actor);
 if(!state)fail('fence-required');
 if(state.next>=Number.MAX_SAFE_INTEGER)fail('fence-exhausted');
 const {record}=await readAdmission(tx,db,actor);
 validateFenceSlot(state,record);
 const requestId=requested??record?.input.requestId??null;
 const slotState=!record?'empty':record.input.requestId===requestId?'same':'other';
 const blocked=(status)=>({status,requestId,releaseConfirmed:false,slotState,nextIntentPossible:false,snapshot:null});
 // No local ID and no server slot does NOT prove any previous operation.
 if(requestId===null)return blocked('empty');
 const kind=classifyFence(state,requestId);
 const parsed=parseFenceId(requestId);
 const offer={namespace:state.namespace,sequence:parsed.sequence};
 const row=(await tx.get(ledgerRef(db,actor,{requestId}))).data();
 if(kind==='retired'){
  // A pruned or competing ID is not a terminal result. An unexpected surviving
  // ledger for an ID outside the retained ring is an integrity fault.
  if(row!==undefined)fail('fence-corrupt');
  return blocked('retired');
 }
 let outcome,exactScope=false;
 if(kind==='current'){
  if(slotState!=='same'){
   if(row!==undefined)fail('fence-corrupt');
   if(input&&makeFencedRequestId(offer,actor,input)!==requestId)fail('command-conflict');
   return blocked('unknown');
  }
  exactScope=same(record.actor,admissionScope(actor));
  if(input&&!exactScope)fail('admission-quarantined');
  if(input&&!same(record.input,input))fail('command-conflict');
  if(row===undefined)return blocked('unknown');
  outcome=storedOutcome(row,record.actor,record.input);
 }else{
  // Exact retained ring entry MUST have its ledger. Never turn loss into retired.
  if(row===undefined)fail('fence-corrupt');
  outcome=historicalRecord(row,actor,requestId);
  exactScope=row.actorRole===actor.role&&row.actorVersion===actor.version;
  if(exactScope){
   // The old schema did not store actor nick separately. Recompute the digest
   // under the current nick; disagreement is ambiguous and must fail closed.
   if(makeFencedRequestId(offer,actor,row.input)!==requestId)fail('fence-corrupt');
   if(input&&!same(validateCoreCommand(row.input),input))fail('command-conflict');
  }else if(input)fail('admission-quarantined');
 }
 const releaseConfirmed=kind==='historical';
 // An exact terminal result alone never implies release. A newer slot blocks
 // new intent even when the requested older ID is authoritatively released.
 const nextIntentPossible=releaseConfirmed&&slotState==='empty';
 // All canonical shared views must be read coherently, with their own manifest
 // domain revisions, and cover the historical committed/unchanged revision.
 // Verify this even when a slot is still occupied; never return stale proof.
 const current=await readCoreViews(tx,db,actor.role,DEFAULT_CORE_VIEWS);
 if(outcome.status!=='cancelled'&&current.revision<outcome.revision)fail('core-unavailable');
 const result={status:outcome.status,requestId,releaseConfirmed,slotState,nextIntentPossible,
  snapshot:nextIntentPossible?current:null};
 // Only exact original scope + supplied canonical input receives historical
 // revision; ID-only recovery and changed scope get minimal historical status.
 if(exactScope&&input&&outcome.status!=='cancelled')result.outcomeRevision=outcome.revision;
 return result;
}
