// Pure assignment planner. Role checks here are UI/fixture checks, NOT server authorization.
// Do not connect this planner to a production writer without an approved trusted boundary.
import {ASSET_KEYS,IDENTITY_FIELD,createFamilyIdentitySnapshotResolver} from "./familyIdentities.mjs";
import {WAR_IDENTITY_FIELD,pruneIdentityEvidence} from "./identityLifecycle.mjs";
import {warIdentityVersion} from "./warIdentityVisual.mjs";
import {normNick} from "./walkiQuality.js";
const own=(o,k)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const id=v=>Number.isSafeInteger(v)&&v>0?String(v):typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v&&!Array.from(v).some(ch=>ch.charCodeAt(0)<32||ch.charCodeAt(0)===127)?v:null;
const unique=a=>new Set(a).size===a.length;
const validKey=k=>ASSET_KEYS.includes(k);
const epoch=d=>!own(d,"eventImportRestoreRevision")?null:typeof d.eventImportRestoreRevision==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(d.eventImportRestoreRevision)?d.eventImportRestoreRevision:undefined;
export function prepareIdentityAssignment(data,ready,role){
 const r=data?.czlonkowie;
 if(role!=="admin"||ready!==true||!plain(data)||epoch(data)===undefined||!Array.isArray(r)||!r.length||r.length>20||
 !r.every(m=>plain(m)&&id(m.id)!==null&&typeof m.nazwa==="string"&&m.nazwa.trim()===m.nazwa&&m.nazwa.length<=200&&!!normNick(m.nazwa)&&!/^Osoba \d+$/.test(m.nazwa))||
 !unique(r.map(m=>id(m.id)))||!unique(r.map(m=>normNick(m.nazwa))))return null;
 const key=warIdentityVersion([epoch(data),data.eventMembershipV1??null,r]);
 if(key===null)return null;
 const resolve=createFamilyIdentitySnapshotResolver(data,true);
 const members=r.map(m=>({id:id(m.id),name:m.nazwa,hasBinding:own(m,IDENTITY_FIELD),
  currentKey:resolve(m.id)?m[IDENTITY_FIELD].assetKey:null,
  claimedKey:validKey(m[IDENTITY_FIELD]?.assetKey)?m[IDENTITY_FIELD].assetKey:null}));
 return {key,members};
}
export function planIdentityAssignment(data,request,{role,ready}={}){
 const review=prepareIdentityAssignment(data,ready,role);
 if(!review||request?.key!==review.key||request.confirmed!==true)throw Error("Brak uprawnienia lub skład zmienił się. Sprawdź ponownie.");
 const member=review.members.find(m=>m.id===request.memberId);
 const assetKey=request.assetKey;
 if(!member||(assetKey!==null&&!validKey(assetKey)))throw Error("Nieprawidłowy członek lub grafika.");
 if(assetKey!==null&&review.members.some(m=>m.id!==member.id&&m.claimedKey===assetKey))throw Error("Ta grafika jest już przypisana innemu członkowi.");
 if(assetKey===null?!member.hasBinding:member.currentKey===assetKey)return {status:"bez_zmian",data};
 const members=data.czlonkowie.map(m=>{
  if(id(m.id)!==member.id)return m;
  const {[IDENTITY_FIELD]:ignored,...rest}=m;
  return assetKey===null?rest:{...rest,[IDENTITY_FIELD]:{version:1,approved:true,memberId:member.id,assetKey,restoreRevision:epoch(data)}};
 });
 // Revoking or changing art must never resurrect old evidence when art is reassigned.
 // Keep unrelated rows and never generate/refresh proof hashes on this path.
 const next={...data,czlonkowie:members};
 if(own(data,WAR_IDENTITY_FIELD)){
  const pruned=pruneIdentityEvidence(data,data.walki);
  if(pruned===null)delete next[WAR_IDENTITY_FIELD];
  else{
   const registry=pruned??data[WAR_IDENTITY_FIELD];
   const entries=registry.entries.map(e=>({...e,rows:e.rows.filter(row=>row.memberId!==member.id)})).filter(e=>e.rows.length);
   if(entries.length)next[WAR_IDENTITY_FIELD]={...registry,entries};
   else delete next[WAR_IDENTITY_FIELD];
  }
 }
 return {status:"ok",data:next};
}

// A backup is only a list of suggestions, never an authorization or a proof source.
// Only an explicit owner selection can re-approve a matching, currently unassigned ID.
export function prepareIdentityRestoreReview(data,backup,ready,role){
 const current=prepareIdentityAssignment(data,ready,role);
 const source=backup?.main??backup?.dane;
 const prior=prepareIdentityAssignment(source,true,role);
 if(!current||!prior||typeof epoch(data)!=="string"||epoch(data)===epoch(source))return null;
 const candidates=current.members.flatMap(m=>{
  if(m.hasBinding)return [];
  const old=prior.members.find(p=>p.id===m.id&&p.name===m.name&&p.currentKey);
  if(!old||current.members.some(p=>p.claimedKey===old.currentKey))return [];
  return [{memberId:m.id,nickname:m.name,assetKey:old.currentKey}];
 });
 const key=warIdentityVersion([current.key,prior.key,candidates]);
 return key===null?null:{key,candidates};
}
export function planIdentityRestoreReview(data,backup,request,context={}){
 const review=prepareIdentityRestoreReview(data,backup,context.ready,context.role);
 const ids=request?.memberIds;
 if(!review||request?.key!==review.key||request.confirmed!==true||!Array.isArray(ids)||!ids.length||!unique(ids)||
 !ids.every(id=>typeof id==="string"&&review.candidates.some(c=>c.memberId===id)))throw Error("Lista odzyskiwania zmieniła się. Sprawdź przypisania ponownie.");
 let next=data;
 for(const c of review.candidates.filter(c=>ids.includes(c.memberId))){
  const current=prepareIdentityAssignment(next,context.ready,context.role);
  next=planIdentityAssignment(next,{key:current.key,memberId:c.memberId,assetKey:c.assetKey,confirmed:true},context).data;
 }
 return {status:"ok",data:next};
}
