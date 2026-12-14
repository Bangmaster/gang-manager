// Defensive lifecycle only. No authorization or creation of approvals.
// Older clients and direct database writes are not controlled by these guards.
import {IDENTITY_FIELD,createFamilyIdentitySnapshotResolver} from "./familyIdentities.mjs";
import {WAR_IDENTITY_FIELD} from "./warIdentityLab.mjs";
import {warIdentityVersion} from "./warIdentityVisual.mjs";
import {normNick} from "./walkiQuality.js";
export {WAR_IDENTITY_FIELD};
const own=(o,k)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const id=v=>Number.isSafeInteger(v)&&v>0?String(v):typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v&&!Array.from(v).some(ch=>ch.charCodeAt(0)<32||ch.charCodeAt(0)===127)?v:null;
const unique=a=>new Set(a).size===a.length;
const revision=d=>!own(d,"eventImportRestoreRevision")?null:typeof d.eventImportRestoreRevision==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(d.eventImportRestoreRevision)?d.eventImportRestoreRevision:undefined;
function rosterKey(members){
 if(!Array.isArray(members)||members.length<1||members.length>20||!members.every(m=>plain(m)&&id(m.id)!==null&&typeof m.nazwa==="string"&&m.nazwa.trim()===m.nazwa&&m.nazwa.length<=200&&!!normNick(m.nazwa)&&!/^Osoba \d+$/.test(m.nazwa))||!unique(members.map(m=>id(m.id)))||!unique(members.map(m=>normNick(m.nazwa))))return null;
 return warIdentityVersion(members.map(m=>[id(m.id),m.nazwa]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0));
}
function withoutBinding(m){
 if(!own(m,IDENTITY_FIELD))return m;
 const {[IDENTITY_FIELD]:ignored,...rest}=m;return rest;
}
// Normal roster edits cannot introduce, replace or resurrect a binding.
// Only retain a currently valid binding for a surviving stable ID.
export function preserveRosterIdentities(data,members){
 if(!Array.isArray(members))return members;
 const before=data?.czlonkowie;
 if(!members.some(m=>own(m,IDENTITY_FIELD))&&!(Array.isArray(before)&&before.some(m=>own(m,IDENTITY_FIELD))))return members;
 const valid=rosterKey(before)!==null&&rosterKey(members)!==null;
 const resolve=createFamilyIdentitySnapshotResolver(data,valid);
 const old=new Map((valid?before:[]).map(m=>[id(m.id),m]));
 return members.map(m=>{
  const clean=withoutBinding(m),prior=old.get(id(m?.id));
  return prior&&resolve(prior.id)?{...clean,[IDENTITY_FIELD]:prior[IDENTITY_FIELD]}:clean;
 });
}
export function rosterIdentityChanged(before,after){
 const key=rosterKey(before);return key===null||key!==rosterKey(after);
}
const hash=v=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v);
function validEntry(e){
 return plain(e)&&Object.keys(e).length===3&&typeof e.battleId==="string"&&id(e.battleId)!==null&&hash(e.battleHash)&&Array.isArray(e.rows)&&e.rows.length>0&&e.rows.length<=20&&e.rows.every(r=>plain(r)&&Object.keys(r).length===2&&typeof r.memberId==="string"&&id(r.memberId)!==null&&hash(r.rowHash))&&unique(e.rows.map(r=>r.memberId))&&unique(e.rows.map(r=>r.rowHash));
}
// undefined = leave untouched; null = remove registry; object = retained subset.
// Do not rehash or upgrade approvals on ordinary legacy writes.
// Attendance-only changes drop the affected proof until a trusted adapter exists.
export function pruneIdentityEvidence(data,nextWalks){
 if(!own(data,WAR_IDENTITY_FIELD))return undefined;
 const r=data[WAR_IDENTITY_FIELD],epoch=revision(data);
 if(epoch===undefined||!plain(r)||Object.keys(r).length!==3||r.version!==1||r.restoreRevision!==epoch||!Array.isArray(r.entries)||r.entries.length>1000||!r.entries.every(validEntry)||!unique(r.entries.map(e=>e.battleId))||!Array.isArray(data.walki)||!Array.isArray(nextWalks))return null;
 function index(walks){
  const map=new Map();
  for(const w of walks){const k=id(w?.id);if(k!==null)map.set(k,map.has(k)?null:w);}
  return map;
 }
 const old=index(data.walki),next=index(nextWalks);
 const entries=r.entries.filter(e=>{
  const a=old.get(e.battleId),b=next.get(e.battleId);
  if(!a||!b)return false;
  const version=warIdentityVersion(a);return version!==null&&version===warIdentityVersion(b);
 });
 if(!entries.length)return null;
 return entries.length===r.entries.length?undefined:{...r,entries};
}
// Backup remains a faithful export; restore does not reactivate old identity metadata.
export function stripRestoredIdentities(data){
 if(!plain(data))return data;
 const {[WAR_IDENTITY_FIELD]:ignored,...rest}=data;
 return Array.isArray(rest.czlonkowie)?{...rest,czlonkowie:rest.czlonkowie.map(withoutBinding)}:rest;
}
