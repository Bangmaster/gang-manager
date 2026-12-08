// FAMILY SEASON RECORDER CORE v1. Offline only; no Firebase, UI, or worker calls.
import {snapshot} from './v4Safety.mjs';
import {normalizeRewardModel,REWARD_V2} from './rewardProfile.mjs';
export const RECORDER_VERSION=1;
export const MAX_RECORD_BYTES=64*1024;
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const check=(v,m)=>{if(!v)throw Error('Recorder: '+m);};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const id=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const kindOk=k=>['złote','diamentowe'].includes(k);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const json=x=>JSON.stringify(x);
const sorted=x=>Array.isArray(x)?x.map(sorted):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sorted(x[k])])):x;
const same=(a,b)=>json(sorted(a))===json(sorted(b));
export function recordBytes(x){let n=0;for(const c of json(x)){const v=c.codePointAt(0);n+=v<128?1:v<2048?2:v<65536?3:4;}return n;}
const bounded=x=>{check(recordBytes(x)<=MAX_RECORD_BYTES,'przekroczony limit rekordu');return x;};
const key=(p,t,c)=>p.id+'_'+t.id+'_'+c.nazwa;
const orderedKeys=(members,decks)=>members.flatMap(p=>decks.flatMap(t=>t.karty.map(c=>key(p,t,c))));
const bitmap=(keys,map)=>{let out='';for(let i=0;i<keys.length;i+=6){let v=0;for(let j=0;j<6&&i+j<keys.length;j++)if(Object.hasOwn(map,keys[i+j])&&map[keys[i+j]]===true)v|=1<<j;out+=alphabet[v];}return out;};
function unpack(bits,keys){
 check(typeof bits==='string'&&bits.length===Math.ceil(keys.length/6),'nieprawidłowa długość bitmapy');
 const entries=[];for(let i=0;i<bits.length;i++){const v=alphabet.indexOf(bits[i]);check(v>=0,'błędny znak bitmapy');for(let j=0;j<6;j++){const pos=i*6+j;if(v&(1<<j)){check(pos<keys.length,'niezerowy padding bitmapy');entries.push([keys[pos],true]);}}}return Object.fromEntries(entries);
}
function quality(q){
 check(obj(q)&&int(q.ignoredOwnedKeys)&&int(q.ignoredDuplicateKeys)&&int(q.defaultedCircles)&&q.defaultedCircles<=20,'błędna jakość danych');
 return {ignoredOwnedKeys:q.ignoredOwnedKeys,ignoredDuplicateKeys:q.ignoredDuplicateKeys,defaultedCircles:q.defaultedCircles,duplicateCounts:'presence-only'};
}
export function encodeSnapshot(data){
 const s=snapshot(data),byId=new Map(s.talie.map(t=>[String(t.id),t]));
 // Retain original deck, card and roster order for legacy tie breaks.
 const decks=data.talie.map(t=>byId.get(String(t.id))),members=s.czlonkowie,keys=orderedKeys(members,decks),known=new Set(keys);
 const q=quality({ignoredOwnedKeys:Object.keys(data.posiadane).filter(k=>!known.has(k)).length,ignoredDuplicateKeys:Object.keys(data.duplikaty).filter(k=>!known.has(k)).length,defaultedCircles:data.czlonkowie.filter(p=>p.krag==null).length});
 return bounded({version:RECORDER_VERSION,codec:'bitmap6-v1',decks,members,owned:bitmap(keys,s.posiadane),duplicates:bitmap(keys,s.duplikaty),quality:q});
}
export function decodeSnapshot(p){
 check(obj(p)&&p.version===RECORDER_VERSION&&p.codec==='bitmap6-v1','nieobsługiwany format');
 bounded(p);check(Object.keys(p).length===7&&Array.isArray(p.decks)&&p.decks.length===15&&p.decks.every(t=>obj(t)&&Array.isArray(t.karty)&&t.karty.length===9&&t.karty.every(obj))&&Array.isArray(p.members)&&p.members.length>=1&&p.members.length<=20&&p.members.every(obj),'błędny katalog');
 const q=quality(p.quality);check(q.defaultedCircles<=p.members.length&&same(q,p.quality),'błędna jakość');
 const keys=orderedKeys(p.members,p.decks);
 const data={talie:p.decks,czlonkowie:p.members,posiadane:unpack(p.owned,keys),duplikaty:unpack(p.duplicates,keys)};
 const canonical=encodeSnapshot(data);
 for(const k of ['decks','members','owned','duplicates'])check(same(canonical[k],p[k]),'niekanoniczny snapshot');
 return {talie:canonical.decks,czlonkowie:canonical.members,posiadane:data.posiadane,duplikaty:data.duplikaty};
}
// Exact canonical equality rather than a short collision-prone hash. Order of arrays is retained.
export function snapshotKey(p){decodeSnapshot(p);return json(sorted(p));}
function stamp(x){check(typeof x==='string'||typeof x==='number','brak czasu');const n=typeof x==='number'?x:Date.parse(x);check(Number.isSafeInteger(n)&&n>0&&n<=8640000000000000,'nieprawidłowy czas');return new Date(n).toISOString();}
function identity(seasonId,eventId,phase,at){
 check(id(seasonId)&&id(eventId),'brak identyfikatora sezonu lub zdarzenia');
 const recordId=[seasonId,eventId,phase].map(x=>encodeURIComponent(x).replace(/~/g,'%7E')).join('~');
 check(recordBytes(recordId)<1500,'zbyt długi identyfikator');
 return {type:'family-season-recorder',version:RECORDER_VERSION,recordId,seasonId,eventId,phase,at:stamp(at)};
}
function scopeIds(v,allowed){check(Array.isArray(v)&&v.every(x=>typeof x==='string'&&allowed.has(x))&&new Set(v).size===v.length,'błędny zakres');return [...v];}
function normalizeScope(scope,data){
 if(scope==null)return null;
 check(obj(scope),'błędny zakres');
 const members=new Set(data.czlonkowie.map(p=>String(p.id))),decks=new Set(data.talie.map(t=>String(t.id)));
 const {donorIds,receiverIds,deckIds,maxReceive,limits}=scope;
 check(int(maxReceive)&&maxReceive<=20&&obj(limits),'błędny limit odbioru');
 const out=Object.fromEntries(Object.entries(limits).map(([p,n])=>{check(members.has(p)&&int(n)&&n<=20,'błędny limit gracza');return [p,n];}));
 return {donorIds:scopeIds(donorIds,members),receiverIds:scopeIds(receiverIds,members),deckIds:scopeIds(deckIds,decks),maxReceive,limits:out};
}
const limit=(q,p)=>Object.hasOwn(q.limits,p)?q.limits[p]:q.maxReceive||20;
function rowsPlan(rows,data,kind,scope){
 check(Array.isArray(rows)&&rows.length<=20,'błędna rozpiska');
 const players=new Map(data.czlonkowie.map(p=>[p.nazwa,p])),decks=new Map(data.talie.map(t=>[t.nazwa,t]));
 const donors=new Set(),received=new Set(),counts=new Map();
 return rows.map(w=>{
  check(obj(w),'błędny wiersz');
  const d=players.get(w.od),p=players.get(w.do),t=decks.get(w.talia),c=t?.karty.find(x=>x.nazwa===w.karta);
  check(d&&p&&t&&c&&d!==p&&c.typ===(kind==='złote'?'złota':'diamentowa')&&data.duplikaty[key(d,t,c)]===true&&!data.posiadane[key(p,t,c)],'nielegalny przydział');
  const di=String(d.id),pi=String(p.id),ti=String(t.id),k=key(p,t,c);
  check(!donors.has(di)&&!received.has(k),'powtórzony przydział');
  const n=(counts.get(pi)||0)+1;
  if(scope)check(scope.donorIds.includes(di)&&scope.receiverIds.includes(pi)&&scope.deckIds.includes(ti)&&n<=limit(scope,pi),'przydział poza zakresem');
  donors.add(di);received.add(k);counts.set(pi,n);
  return {od:w.od,do:w.do,talia:w.talia,karta:w.karta};
 });
}
// Eligibility means at least one individually legal edge, not simultaneous allocation.
export function eligibleRecipients(data,kind,scope){
 check(kindOk(kind),'nieobsługiwany typ wymiany');
 const s=decodeSnapshot(encodeSnapshot(data)),q=normalizeScope(scope,s);
 if(!q)return null;
 const eligible=new Set();
 for(const p of s.czlonkowie){const pi=String(p.id);if(!q.receiverIds.includes(pi)||limit(q,pi)===0)continue;
  for(const t of s.talie){if(!q.deckIds.includes(String(t.id)))continue;
   for(const c of t.karty){if(c.typ!==(kind==='złote'?'złota':'diamentowa')||s.posiadane[key(p,t,c)])continue;
    if(s.czlonkowie.some(d=>d!==p&&q.donorIds.includes(String(d.id))&&s.duplikaty[key(d,t,c)]===true))eligible.add(pi);
   }
  }
 }
 return [...eligible];
}
const settingKeys=new Set(['tryb','sprawiedliwe','maxKartNaOsobe','limitKartOsoby','ignorujTrudne','target','budgetMs','engagement','streak','signalAt','coverage','observations','thresholds','scopeVersion','choiceReason','rewardModel']);
const choiceReasons=new Set(['ammo','deck','circle','fairness','other']);
function settingsValue(v,depth=0){
 check(depth<=5,'zbyt głębokie ustawienia');
 if(v===null||typeof v==='boolean'||(typeof v==='string'&&v.length<=200)||(typeof v==='number'&&Number.isFinite(v)))return v;
 if(Array.isArray(v)){check(v.length<=200,'zbyt długa lista ustawień');return v.map(x=>settingsValue(x,depth+1));}
 check(obj(v)&&Object.keys(v).length<=100,'nieprawidłowe ustawienia');
 return Object.fromEntries(Object.keys(v).sort().map(k=>{check(id(k)&&!['__proto__','prototype','constructor','pin','password','token','email'].includes(k.toLowerCase()),'błędny klucz ustawień');return [k,settingsValue(v[k],depth+1)];}));
}
function safeSettings(x){if(x==null)return null;check(obj(x)&&Object.keys(x).every(k=>settingKeys.has(k)),'nieznane ustawienie');check(!Object.hasOwn(x,'choiceReason')||x.choiceReason===null||choiceReasons.has(x.choiceReason),'nieznany powód wyboru');if(Object.hasOwn(x,'rewardModel')){check(typeof x.rewardModel==='string','błędny model nagród');normalizeRewardModel(x.rewardModel);if(x.rewardModel===REWARD_V2)check(!Object.hasOwn(x,'thresholds'),'model v2 nie dopuszcza zastępczego AMMO progów');}return settingsValue(x);}
export function buildRoundRecord({seasonId,roundId,at,data,kind,plans,selected,algorithmVersion,scope=null,settings=null}){
 check(kindOk(kind)&&['v1','v3','v4','targetedV1'].includes(selected)&&id(algorithmVersion)&&obj(plans),'błędne metadane wymiany');
 const state=encodeSnapshot(data),s=decodeSnapshot(state),q=normalizeScope(scope,s);
 const out={};for(const [a,rows] of Object.entries(plans)){check(['v1','v3','v4','targetedV1'].includes(a),'nieznany algorytm');out[a]=rows===null?null:rowsPlan(rows,s,kind,q);}
 check(Array.isArray(out[selected])&&out[selected].length>0,'brak wybranej rozpiski');
 return bounded({...identity(seasonId,roundId,'published',at),kind,algorithmVersion,selected,scope:q,settings:safeSettings(settings),snapshot:state,plans:out,eligible:eligibleRecipients(s,kind,q)});
}
export function buildScanRecord({seasonId,scanId,at,data}){
 return bounded({...identity(seasonId,scanId,'scan',at),snapshot:encodeSnapshot(data)});
}
// Separate immutable closure event. Sender confirmations are not proof of receipt in the game.
export function buildCloseRecord({seasonId,roundId,at,kind,finalRows,confirmedSenders}){
 check(kindOk(kind)&&Array.isArray(finalRows)&&finalRows.length<=20&&Array.isArray(confirmedSenders),'błędne zamknięcie');
 const donors=new Set(),rows=finalRows.map(w=>{
  check(obj(w)&&['od','do','talia','karta'].every(k=>id(w[k]))&&w.od!==w.do&&!donors.has(w.od),'błędny końcowy wiersz');
  donors.add(w.od);return {od:w.od,do:w.do,talia:w.talia,karta:w.karta};
 });
 check(confirmedSenders.every(n=>donors.has(n))&&new Set(confirmedSenders).size===confirmedSenders.length,'błędne potwierdzenia');
 return bounded({...identity(seasonId,roundId,'closed',at),kind,rows,confirmedSenders:[...confirmedSenders].sort(),confirmationEvidence:'sender-declaration-only'});
}
// Immutable cancellation of an ordinary published round; no sender declarations allowed.
export function buildCancelRecord({seasonId,roundId,at,kind,finalRows,confirmedSenders}){
 check(Array.isArray(confirmedSenders)&&confirmedSenders.length===0,'anulowanie po potwierdzeniu niedozwolone');
 const closed=buildCloseRecord({seasonId,roundId,at,kind,finalRows,confirmedSenders});
 return bounded({...identity(seasonId,roundId,'cancelled',at),kind,rows:closed.rows,confirmedSenders:[],cancellationEvidence:'no-current-sender-declarations'});
}
// Storage adapter must apply this decision atomically. No IO in core.
export function recordDecision(existing,incoming){
 check(obj(incoming)&&incoming.type==='family-season-recorder'&&incoming.version===RECORDER_VERSION&&['published','scan','closed','cancelled'].includes(incoming.phase),'błędny rekord');
 const expected=identity(incoming.seasonId,incoming.eventId,incoming.phase,incoming.at);
 check(incoming.recordId===expected.recordId&&incoming.at===expected.at,'błędna tożsamość rekordu');
 bounded(incoming);
 if(existing==null)return 'create';
 check(obj(existing)&&existing.recordId===incoming.recordId,'inny identyfikator');
 return same(existing,incoming)?'duplicate':'conflict';
}
