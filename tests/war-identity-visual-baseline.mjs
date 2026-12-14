// TEST ONLY: frozen adapter at 0c48bf35dc936ba7e7e13b6656aacf269b6ca8b0; imports adjusted for tests.
// Read-only visual adapter. No production proof source or proof writer exists in MVP VISUAL.
// An external, explicitly approved proof must bind an exact raw battle AND row, stable
// current member ID, and restore epoch. A name/alias/date/row.memberId alone is not proof.
// Version strings are deterministic equality tokens, NOT cryptographic signatures or authorization.
import {createFamilyIdentitySnapshotResolver} from "../src/familyIdentities.mjs";
import {normNick} from "../src/walkiQuality.js";
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const id=v=>Number.isSafeInteger(v)&&v>0?String(v):typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v&&!Array.from(v).some(ch=>ch.charCodeAt(0)<32||ch.charCodeAt(0)===127)?v:null;
const amount=v=>Number.isSafeInteger(v)&&v>=0;
const name=v=>typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=200&&normNick(v);
const none=()=>null;
const EMPTY=Object.freeze({battle:none,season:none});
export function warIdentityVersion(value){
 let nodes=0;
 function canonical(v,depth){
  if(++nodes>20000||depth>12)throw Error("Version bounds");
  if(v===null||typeof v==="string"||typeof v==="boolean")return v;
  if(typeof v==="number"&&Number.isFinite(v))return v;
  if(Array.isArray(v))return Array.from(v,x=>canonical(x,depth+1));
  if(!plain(v))throw Error("Invalid version");
  return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k],depth+1)]));
 }
 try{const version=JSON.stringify(canonical(value,0));return version.length<=250000?version:null;}catch{return null;}
}
function validRow(g){return plain(g)&&name(g.nazwa)&&amount(g.obrazenia)&&amount(g.tarcze);}
const unique=(xs,key)=>new Set(xs.map(key)).size===xs.length;
export function createWarIdentityVisualResolver({data,ready,proofs}={}){
 if(ready!==true||!plain(data)||!Array.isArray(data.czlonkowie)||!Array.isArray(data.walki)||!Array.isArray(proofs)||!proofs.length)return EMPTY;
 const revision=own(data,"eventImportRestoreRevision")?data.eventImportRestoreRevision:null;
 if(own(data,"eventImportRestoreRevision")&&(typeof revision!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(revision)))return EMPTY;
 const roster=data.czlonkowie,walki=data.walki;
 if(!roster.every(p=>plain(p)&&id(p.id)!==null&&name(p.nazwa))||!unique(roster,p=>id(p.id))||!unique(roster,p=>normNick(p.nazwa)))return EMPTY;
 if(!walki.every(w=>plain(w)&&id(w.id)!==null&&Array.isArray(w.gracze))||!unique(walki,w=>id(w.id)))return EMPTY;
 const resolve=createFamilyIdentitySnapshotResolver(data,ready);
 const byId=new Map(roster.map(p=>[id(p.id),p]));
 const byBattle=new Map();
 for(const proof of proofs){
  if(!plain(proof)||id(proof.battleId)===null)continue;
  const k=id(proof.battleId);if(!byBattle.has(k))byBattle.set(k,[]);byBattle.get(k).push(proof);
 }
 const entries=new Map();
 for(const w of walki){
  const k=id(w.id),version=warIdentityVersion(w),rows=w.gracze;
  if(version===null||!rows.every(validRow)||!unique(rows,g=>normNick(g.nazwa)))continue;
  const claims=byBattle.get(k)||[],bound=new Map();
  for(const g of rows){
   const rowVersion=warIdentityVersion(g);
   if(rowVersion===null||g.konfliktOdczytu||g.sugestiaNicku||g.duplikatOdczytu)continue;
   const matching=claims.filter(p=>p.rowVersion===rowVersion);
   if(matching.length!==1)continue;
   const p=matching[0],member=byId.get(id(p.memberId));
   if(Object.keys(p).length!==7||!["version","approved","battleId","memberId","restoreRevision","battleVersion","rowVersion"].every(k=>own(p,k))||
      p.version!==1||p.approved!==true||typeof p.memberId!=="string"||p.battleId!==k||p.restoreRevision!==revision||p.battleVersion!==version||
      !member||member.nazwa!==g.nazwa||(own(g,"memberId")&&id(g.memberId)!==p.memberId)||
      claims.filter(x=>id(x.memberId)===p.memberId).length!==1)continue;
   const bundle=resolve(p.memberId);if(bundle)bound.set(rowVersion,{memberId:p.memberId,bundle});
  }
  if(bound.size)entries.set(k,{version,bound});
 }
 function battle(w,source){
  if(source!==walki||!plain(w))return null;
  const entry=entries.get(id(w.id));
  if(!entry||warIdentityVersion(w)!==entry.version)return null;
  const row=g=>entry.bound.get(warIdentityVersion(g))?.bundle||null;
  const positive=w.gracze.filter(g=>g.obrazenia>0);
  const max=positive.length?Math.max(...positive.map(g=>g.obrazenia)):0;
  const leaders=positive.filter(g=>g.obrazenia===max);
  const winner=leaders.length===1&&row(leaders[0])?{row:leaders[0],asset:row(leaders[0]).mvp}:null;
  return {row,winner};
 }
 function season(g,source){
  if(source!==walki||!g||!name(g.nazwa)||!amount(g.obrazeniaLacznie)||!Number.isSafeInteger(g.uczestnictwa)||g.uczestnictwa<1)return null;
  let memberId=null,bundle=null,total=0,count=0;
  for(const w of walki){
   // A malformed or ambiguous raw row cannot silently disappear from the proof set.
   if(!w.gracze.every(validRow)||!unique(w.gracze,r=>normNick(r.nazwa)))return null;
   const matching=w.gracze.filter(r=>normNick(r.nazwa)===normNick(g.nazwa));
   for(const r of matching){
    if(r.nazwa!==g.nazwa)return null;
    const entry=entries.get(id(w.id)),binding=entry?.bound.get(warIdentityVersion(r));
    if(!binding||warIdentityVersion(w)!==entry.version||(memberId!==null&&memberId!==binding.memberId))return null;
    memberId=binding.memberId;bundle=binding.bundle;total+=r.obrazenia;count++;
   }
  }
  return count===g.uczestnictwa&&total===g.obrazeniaLacznie?bundle:null;
 }
 return Object.freeze({battle,season});
}
