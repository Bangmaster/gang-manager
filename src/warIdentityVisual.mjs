// Read-only visual adapter. No production proof source or proof writer exists in MVP VISUAL.
// An external, explicitly approved proof must bind an exact raw battle AND row, stable
// current member ID, and restore epoch. A name/alias/date/row.memberId alone is not proof.
// Version strings are deterministic equality tokens, NOT cryptographic signatures or authorization.
import {createFamilyIdentitySnapshotResolver} from "./familyIdentities.mjs";
import {normNick} from "./walkiQuality.js";
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const id=v=>Number.isSafeInteger(v)&&v>0?String(v):typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v&&!Array.from(v).some(ch=>ch.charCodeAt(0)<32||ch.charCodeAt(0)===127)?v:null;
const amount=v=>Number.isSafeInteger(v)&&v>=0;
const name=v=>typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=200&&normNick(v);
const none=()=>null;
const EMPTY=Object.freeze({battle:none,season:none,seasonMany:groups=>Array.isArray(groups)?groups.map(none):[]});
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
   if(rowVersion===null||g.konfliktOdczytu||g.sugestiaNicku||(g.duplikatOdczytu&&!own(g,"identityManualMemberId")&&!own(g,"identityOverlapMemberId")))continue;
   const matching=claims.filter(p=>p.rowVersion===rowVersion);
   if(matching.length!==1)continue;
   const p=matching[0],member=byId.get(id(p.memberId));
   if(Object.keys(p).length!==7||!["version","approved","battleId","memberId","restoreRevision","battleVersion","rowVersion"].every(k=>own(p,k))||
      p.version!==1||p.approved!==true||typeof p.memberId!=="string"||p.battleId!==k||p.restoreRevision!==revision||p.battleVersion!==version||
      !member||member.nazwa!==g.nazwa||(own(g,"memberId")&&id(g.memberId)!==p.memberId)||(own(g,"identityManualMemberId")&&g.identityManualMemberId!==p.memberId)||(own(g,"identityOverlapMemberId")&&g.identityOverlapMemberId!==p.memberId)||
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
 // A batch is scoped to one current source read. Never persist a season cache:
 // re-check exact raw battle versions, even if the array reference has not changed.
 function seasonMany(groups,source){
  if(!Array.isArray(groups))return [];
  const empty=()=>groups.map(none);
  if(source!==walki)return empty();
  const validGroup=g=>g&&name(g.nazwa)&&amount(g.obrazeniaLacznie)&&Number.isSafeInteger(g.uczestnictwa)&&g.uczestnictwa>=1;
  const keys=groups.map(g=>validGroup(g)?normNick(g.nazwa):null);
  const totals=new Map(keys.filter(k=>k!==null).map(k=>[k,{nickname:null,memberId:null,bundle:null,total:0,count:0,invalid:false}]));
  if(!totals.size)return empty();
  for(const w of walki){
   // A malformed or ambiguous raw row invalidates every season identity, not just its player.
   if(!plain(w)||!Array.isArray(w.gracze)||!w.gracze.every(validRow)||!unique(w.gracze,r=>normNick(r.nazwa)))return empty();
   const entry=entries.get(id(w.id));
   let versionChecked=false,versionMatches=false;
   for(const r of w.gracze){
    if(!validRow(r))return empty();
    const t=totals.get(normNick(r.nazwa));
    if(!t||t.invalid)continue;
    if(!entry){t.invalid=true;continue;}
    if(!versionChecked){versionMatches=warIdentityVersion(w)===entry.version;versionChecked=true;}
    const binding=versionMatches?entry.bound.get(warIdentityVersion(r)):null;
    if(!binding||(t.nickname!==null&&t.nickname!==r.nazwa)||(t.memberId!==null&&t.memberId!==binding.memberId)){t.invalid=true;continue;}
    t.nickname=r.nazwa;t.memberId=binding.memberId;t.bundle=binding.bundle;t.total+=r.obrazenia;t.count++;
   }
  }
  return groups.map((g,i)=>{
   const t=totals.get(keys[i]);
   return t&&!t.invalid&&t.nickname===g.nazwa&&t.count===g.uczestnictwa&&t.total===g.obrazeniaLacznie?t.bundle:null;
  });
 }
 function season(g,source){return seasonMany([g],source)[0];}
 return Object.freeze({battle,season,seasonMany});
}
