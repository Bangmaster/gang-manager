// Narrow allowlist for collection-only migration. No production I/O.
// Unknown data is a blocker, not silently discarded or repaired.
import {validCircle,validReward,rewardFields} from '../../src/circleRewards.mjs';
const fail=code=>{throw Error(code);};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function fields(v,allowed,required=[]){
 if(!plain(v)||Object.keys(v).some(k=>!allowed.includes(k))||required.some(k=>!own(v,k)))fail('schema-review-required');
}
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
const id=v=>text(v)||Number.isSafeInteger(v);
const legacyNick=v=>v.toLowerCase().replace(/ą/g,'a').replace(/ć/g,'c').replace(/ę/g,'e').replace(/ł/g,'l').replace(/ń/g,'n').replace(/ó/g,'o').replace(/ś/g,'s').replace(/[źż]/g,'z').trim();
const authNick=v=>v.normalize('NFKC').trim().toLowerCase();
function unique(rows){if(new Set(rows).size!==rows.length)fail('ambiguous-identity');}
function members(v){
 if(!Array.isArray(v))fail('schema-review-required');
 const out=v.map(p=>{
  fields(p,['id','nazwa','krag','kragEvent'],['id','nazwa']);
  if(!id(p.id)||!text(p.nazwa))fail('invalid-member');
  const q={id:p.id,nazwa:p.nazwa};
  for(const key of ['krag','kragEvent'])if(own(p,key)){
   if(!validCircle(p[key]))fail('invalid-circle');
   q[key]=p[key];
  }
  return q;
 });
 unique(out.map(p=>String(p.id)));unique(out.map(p=>authNick(p.nazwa)));unique(out.map(p=>legacyNick(p.nazwa)));
 return out;
}
function decks(v,event){
 if(!Array.isArray(v))fail('schema-review-required');
 const out=v.map(d=>{
  if(!plain(d))fail('schema-review-required');
  const rewards=rewardFields(d);
  fields(d,['id','numer','nazwa','karty',...rewards],['id','numer','nazwa','karty']);
  if(!id(d.id)||!Number.isSafeInteger(d.numer)||d.numer<1||typeof d.nazwa!=='string'||d.nazwa.length>200||!Array.isArray(d.karty)||(!d.nazwa.trim()&&d.karty.length))fail('invalid-deck');
  const cards=d.karty.map(c=>{
   fields(c,['nazwa','typ'],['nazwa','typ']);
   if(!text(c.nazwa)||!['złota','diamentowa'].includes(c.typ)||(event&&c.typ!=='diamentowa'))fail('invalid-card');
   return {nazwa:c.nazwa,typ:c.typ};
  });
  unique(cards.map(c=>c.nazwa));
  const q={id:d.id,numer:d.numer,nazwa:d.nazwa,karty:cards};
  for(const key of rewards)if(own(d,key)){
   if(!validReward(d[key]))fail('invalid-reward');
   q[key]=d[key];
  }
  return q;
 });
 unique(out.map(d=>String(d.id)));unique(out.map(d=>d.numer));
 unique(out.filter(d=>d.nazwa.trim()).map(d=>legacyNick(d.nazwa)));
 return out;
}
function flags(roster,catalog,owned,duplicates){
 if(!plain(owned)||!plain(duplicates))fail('schema-review-required');
 const keys=roster.flatMap(p=>catalog.flatMap(t=>t.karty.map(c=>p.id+'_'+t.id+'_'+c.nazwa)));
 unique(keys);
 const allowed=new Set(keys);
 function map(v){
  const out={};
  for(const k of Object.keys(v)){
   if(!allowed.has(k)||['__proto__','constructor','prototype'].includes(k))fail('orphan-card-key');
   if(typeof v[k]!=='boolean')fail('invalid-card-flag');
   out[k]=v[k];
  }
  return out;
 }
 const p=map(owned),d=map(duplicates);
 if(Object.keys(d).some(k=>d[k]===true&&p[k]!==true))fail('duplicate-without-card');
 return [p,d];
}
// Explicitly separate deferred fields from this partial view, never use as full main.
export function projectCollectionCore(main,event){
 fields(main,['czlonkowie','talie','posiadane','duplikaty','walki','walkiAliasy','archiwumWalk','aktywnaWymiana','_rev'],['czlonkowie','talie','posiadane','duplikaty']);
 const roster=members(main.czlonkowie),catalog=decks(main.talie,false);
 const [p,d]=flags(roster,catalog,main.posiadane,main.duplikaty);
 const core={czlonkowie:roster,talie:catalog,posiadane:p,duplikaty:d};
 let eventCore=null;
 if(event!==null){
  fields(event,['talieEvent','posiadaneEvent','duplikatyEvent','eventEpoch','_rev'],['talieEvent','posiadaneEvent','duplikatyEvent']);
  const t=decks(event.talieEvent,true),[ep,ed]=flags(roster,t,event.posiadaneEvent,event.duplikatyEvent);
  eventCore={talieEvent:t,posiadaneEvent:ep,duplikatyEvent:ed};
  if(own(event,'eventEpoch')){
   if(!text(event.eventEpoch))fail('invalid-event-epoch');
   eventCore.eventEpoch=event.eventEpoch;
  }
 }
 return {core,eventCore};
}
// Explicit trusted pairing; do not infer identity from display name or array index.
export function rosterLinks(roster,bindings){
 if(!Array.isArray(bindings))fail('invalid-roster-link');
 const out=bindings.map(b=>{
  fields(b,['uid','legacyId','accountNick'],['uid','legacyId','accountNick']);
  const p=roster.find(x=>x.id===b.legacyId);
  if(!text(b.uid)||!p||!text(b.accountNick)||authNick(p.nazwa)!==b.accountNick||!/^[\p{L}\p{N}_. -]{2,40}$/u.test(b.accountNick))fail('invalid-roster-link');
  return {uid:b.uid,legacyId:p.id,displayNick:p.nazwa};
 });
 unique(out.map(b=>b.uid));unique(out.map(b=>String(b.legacyId)));
 return out;
}
// Conservative provisional JSON bound per projected doc; not Firestore encoded size.
export const PROJECTION_JSON_LIMIT=512*1024;
export function checkProjectionSize(value){
 if(Buffer.byteLength(JSON.stringify(value),'utf8')>PROJECTION_JSON_LIMIT)fail('projection-size-review');
}
