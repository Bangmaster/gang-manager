// Shared functional adapter for isolated UI and emulator tests.
// The injected context is a UI role, not server authentication. No production transport.
import {planIdentityAssignment,planIdentityRestoreReview} from "./identityManagement.mjs";
import {WAR_IDENTITY_FIELD,planLabAppend,planLabHistoricalReview,planLabEdit,planLabAttendance,labDocumentBytes} from "./warIdentityLab.mjs";
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const staff=role=>role==="admin"||role==="zastepca";
function assignmentPatch(before,p){
 if(p.status==="bez_zmian")return {status:p.status,fields:null};
 const fields={czlonkowie:p.data.czlonkowie};
 if(own(p.data,WAR_IDENTITY_FIELD))fields[WAR_IDENTITY_FIELD]=p.data[WAR_IDENTITY_FIELD];
 const removeWarEvidence=own(before,WAR_IDENTITY_FIELD)&&!own(p.data,WAR_IDENTITY_FIELD);
 if(labDocumentBytes(p.data)>700*1024&&labDocumentBytes(p.data)>labDocumentBytes(before))throw Error("Przekroczony budżet danych IDENTITIES.");
 return {status:p.status,fields,removeWarEvidence};
}
export function applyIdentityWritePatch(data,patch){
 if(!patch.fields)return data;
 const next={...data,...patch.fields};
 if(patch.removeWarEvidence)delete next[WAR_IDENTITY_FIELD];
 return next;
}
export function createIdentityWriteAdapter({transaction,getContext}){
 const owner=c=>c?.role==="admin"&&c.ready===true;
 const staffReady=c=>staff(c?.role)&&c.ready===true;
 const run=(allowed,planner)=>transaction(async data=>{
  const c=getContext();
  if(!allowed(c))throw Error("Brak dostępu lub aktualnych danych IDENTITIES.");
  const p=await planner(data,c);
  const current=getContext();
  if(current?.role!==c.role||!allowed(current))throw Error("Uprawnienia widoku lub gotowość zmieniły się.");
  return p;
 });
 const saved=async p=>{const s=await p;return s==="ok"?true:s;};
 return {
  save:request=>saved(run(owner,(d,c)=>assignmentPatch(d,planIdentityAssignment(d,request,c)))),
  saveRestore:(backup,request)=>saved(run(owner,(d,c)=>assignmentPatch(d,planIdentityRestoreReview(d,backup,request,c)))),
  saveBattle:(w,aliases,confirmation)=>saved(run(confirmation?owner:c=>staff(c?.role),async d=>{
   // Revalidate existing evidence before adding a new result; orphaned or altered
   // historical rows must not become valid just because a battle is added again.
   const clean=own(d,WAR_IDENTITY_FIELD)?applyIdentityWritePatch(d,await planLabEdit(d,d.walki,d.walki)):d;
   const p=await planLabAppend(clean,w,aliases,confirmation);
   return p;
  })),
  reviewHistory:(w,confirmation)=>run(owner,(d)=>planLabHistoricalReview(d,w,confirmation)),
  editBattles:(before,next)=>saved(run(staffReady,d=>planLabEdit(d,before,next))),
  attendance:patches=>run(staffReady,d=>planLabAttendance(d,patches))
 };
}
