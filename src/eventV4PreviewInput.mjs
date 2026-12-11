import {buildEventEngagement} from './eventV4Engagement.mjs';
import {validateEventV4} from './eventV4Priority.mjs';
function adapterFactory(build,validate){
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const time=v=>typeof v==="number"&&Number.isFinite(v)?v:typeof v==="string"&&v.trim()?Date.parse(v):NaN;
 function prepare({eventData,members,walki=[],seasonStart,now,ready=false,memberSince={},lastRound=false,receiverIds,donorIds,activeDeckIds,receiveLimits}={}){
  if(!eventData||typeof eventData.eventEpoch!=="string"||!eventData.eventEpoch.trim()||eventData.eventEpoch==="legacy")throw Error("Brak potwierdzonej epoki eventu.");
  if(!Array.isArray(members))throw Error("Brak składu.");
  const start=time(seasonStart),end=time(now),bounds=new Map();
  // Only caller-verified membership continuity, never infer from a nickname or timestamp-shaped ID.
  for(const p of members){const k=String(p.id);if(own(memberSince,k)){const t=time(memberSince[k]);if(Number.isFinite(t)&&t<=end)bounds.set(p.nazwa,Math.max(start,t))}}
  const rows=Array.isArray(walki)?walki.map(w=>({...w,gracze:Array.isArray(w?.gracze)?w.gracze.filter(g=>bounds.has(g?.nazwa)&&time(w.data)>=bounds.get(g.nazwa)).map(g=>({...g})):w?.gracze})):[];
  // Conflicting level observations at the same timestamp are unusable, regardless of record order.
  const levels=new Map();
  for(const w of rows)for(const g of w.gracze||[]){if(!Number.isSafeInteger(g.poziomAkt)||g.poziomAkt<=0||g.poziomAktNiepewny===true||g.konfliktOdczytu)continue;const k=JSON.stringify([g.nazwa,time(w.data)]);if(!levels.has(k))levels.set(k,new Set());levels.get(k).add(g.poziomAkt)}
  for(const w of rows)for(const g of w.gracze||[])if(levels.get(JSON.stringify([g.nazwa,time(w.data)]))?.size>1)g.poziomAktNiepewny=true;
  const signal=build({members,walki:rows,seasonStart,now,ready});
  const input={eventEpoch:eventData.eventEpoch,talieEvent:eventData.talieEvent,czlonkowie:members.map(p=>({id:p.id,kragEvent:p.kragEvent??1})),posiadaneEvent:eventData.posiadaneEvent,duplikatyEvent:eventData.duplikatyEvent,lastRound,engagement:signal.engagement,...(receiverIds===undefined?{}:{receiverIds}),...(donorIds===undefined?{}:{donorIds}),...(activeDeckIds===undefined?{}:{activeDeckIds}),...(receiveLimits===undefined?{}:{receiveLimits})};
  // Detached snapshot, never mutate caller state or carry live callbacks to the worker.
  validate(input,[]);
  return {input:JSON.parse(JSON.stringify(input)),signal,verifiedMembers:bounds.size};
 }
 return {prepareEventPreview:prepare};
}
export const {prepareEventPreview}=adapterFactory(buildEventEngagement,validateEventV4);
