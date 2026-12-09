// Emulator-only canonical commands. No arbitrary field patch or full snapshot input.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {Timestamp,FieldValue} from 'firebase-admin/firestore';
import {projectCollectionCore,rosterLinks} from './collection-projection.mjs';
import {projectExchangeCore} from './exchange-projection.mjs';
import {validateManifest,requireCoreDocument,planCoreCommit} from './secure-core.mjs';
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
 const previous=snapshot.data();
 if(!previous||previous.actorUid!==actor.uid||previous.actorVersion!==actor.version||previous.actorRole!==actor.role||!same(previous.input,input))fail('command-conflict');
 const result=previous.result;
 if(!exact(result,['status','revision'])||!['committed','unchanged'].includes(result.status)||!Number.isSafeInteger(result.revision)||result.revision!==input.expectedRevision+(result.status==='committed'?1:0))fail('core-unavailable');
 return {status:result.status,revision:result.revision};
}
export async function executeCoreCommand(tx,db,actor,input,now){
 const ledger=db.doc('labCoreCommandLedger/'+hash([actor.uid,input.requestId]));
 // Current actor is checked by caller in this same transaction, even for retries.
 if(input.type==='card')requireOperation(actor,input.collection==='event'?'event.edit':'collections.edit');
 const previous=(await tx.get(ledger)).data();
 if(previous){
  if(previous.actorUid!==actor.uid||previous.actorVersion!==actor.version||previous.actorRole!==actor.role||!same(previous.input,input))fail('command-conflict');
  return {...previous.result,replayed:true};
 }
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
 for(const w of plan.writes)tx.set(db.doc(w.path),w.data);
 if(plan.writes.length){
  tx.create(db.doc('labCoreCommandAudit/'+logId),{actorUid:actor.uid,actorRole:actor.role,actorVersion:actor.version,input,result,createdAt:FieldValue.serverTimestamp()});
  // Intent, not a backup. Actual pre-change snapshot/retention is a separate production blocker.
  if(proposed.backup)tx.create(db.doc('labCoreBackupIntents/'+logId),{actorUid:actor.uid,fromRevision:manifest.revision,toRevision:result.revision,roundId:input.roundId,createdAt:FieldValue.serverTimestamp()});
 }
 tx.create(ledger,{actorUid:actor.uid,actorRole:actor.role,actorVersion:actor.version,input,result,createdAt:FieldValue.serverTimestamp()});
 return {...result,replayed:false};
}
