import {prepareEventBackup,EVENT_BACKUP_MAX_BYTES} from '../src/eventV4Backup.mjs';
import {normalizeContinuitySource} from '../src/eventV4Continuity.mjs';
import {readMembership} from '../src/eventV4Membership.mjs';
import {eventFairHistory} from '../src/eventFairHistory.mjs';
import {prepareEventPreview} from '../src/eventV4PreviewInput.mjs';
import {eventBaselineParams,baselineRows,eventReport} from '../src/exchangeSummary.mjs';

const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const reserved=new Set(['__proto__','constructor','prototype']);
const clone=v=>JSON.parse(JSON.stringify(v));

// JSON.parse validates syntax first. Then independently scan object keys,
// including escaped spellings, to reject duplicate keys and dangerous keys.
export function strictJSON(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>EVENT_BACKUP_MAX_BYTES)throw Error('Nieprawidłowy plik lub limit 20 MB.');
 let parsed;try{parsed=JSON.parse(text);}catch{throw Error('Nieprawidłowy JSON.');}
 const stack=[];
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){
   const start=i++;
   for(;i<text.length;i++){if(text[i]==='\\'){i++;continue;}if(text[i]==='"')break;}
   let j=i+1;while(/\s/.test(text[j]??'')&&j<text.length)j++;
   if(text[j]===':'){
    const k=JSON.parse(text.slice(start,i+1)),keys=stack.at(-1);
    if(!(keys instanceof Set)||keys.has(k)||reserved.has(k))throw Error('Powielony lub zabroniony klucz JSON.');
    keys.add(k);
   }
  }else if(c==='{'||c==='['){stack.push(c==='{'?new Set():null);if(stack.length>100)throw Error('Zbyt głęboka struktura JSON.');}
  else if(c==='}'||c===']')stack.pop();
 }
 return parsed;
}
function minimalRound(row){
 if(!obj(row))return null;
 const fields=['idRozpiski','data','typWymiany','algorytm','eventEpoch','seasonId','powodZamkniecia','potwierdzonychCount','lacznieWymian'];
 const scalar=v=>v===null||['number','string','boolean'].includes(typeof v)?v:null;
 const r=Object.fromEntries(fields.filter(k=>own(row,k)).map(k=>[k,scalar(row[k])]));
 r.eventPolicy={receiverIds:Array.isArray(row.eventPolicy?.receiverIds)?row.eventPolicy.receiverIds.map(scalar):null};
 r.wymiany=Array.isArray(row.wymiany)?row.wymiany.map(w=>obj(w)?Object.fromEntries(['rowId','donorId','receiverId','deckId','od','do','karta'].map(k=>[k,scalar(w[k])])):null):null;
 r.potwierdzone=obj(row.potwierdzone)?Object.fromEntries(Object.entries(row.potwierdzone).map(([k,v])=>[k,scalar(v)])):null;
 return r;
}
export function loadRealBackup(text){
 const raw=strictJSON(text);
 const prepared=prepareEventBackup(raw);
 if(prepared.data.members.some(p=>reserved.has(String(p.id)))||prepared.data.eventData.talieEvent.some(t=>reserved.has(String(t.id))))throw Error('Zabroniony identyfikator.');
 const season=raw.gangi?.typ==='family-gangi'&&raw.gangi?.wersja===1?raw.gangi.aktualny?.id:null;
 const seasonId=typeof season==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(season)&&season!=='legacy'?season:null;
 let history=null,historyIssue='Brak archiwum wymian w backupie.';
 if(typeof raw.historia?.historia==='string'){
  try{
   const h=strictJSON(raw.historia.historia);
   if(!Array.isArray(h)||h.length>50||h.some(r=>!obj(r)))throw Error();
   history=h.map(minimalRound);historyIssue=null;
  }catch{historyIssue='Archiwum wymian jest nieprawidłowe lub niekompletne.';}
 }
 const memory=raw.main.eventMembershipV1;
 // Keep only the membership fields consumed by readMembership. Do not repair
 // corrupt memory by stripping extra keys: preserve invalidity as unavailable.
 const approvalKeys=['memberId','nickname','since','seasonId','seasonStart'];
 const goodMemory=obj(memory)&&Object.keys(memory).length===4&&['version','revision','rosterKey','approvals'].every(k=>own(memory,k))&&memory.version===1&&typeof memory.revision==='string'&&typeof memory.rosterKey==='string'&&Array.isArray(memory.approvals)&&memory.approvals.length<=20&&memory.approvals.every(a=>obj(a)&&Object.keys(a).length===5&&approvalKeys.every(k=>own(a,k)&&['string','number'].includes(typeof a[k])));
 const memberMemory=goodMemory?clone(memory):null;
 const activeId=typeof raw.main.aktywnaWymiana?.idRozpiski==='string'?raw.main.aktywnaWymiana.idRozpiski:null;
 return {prepared,seasonId,history,historyIssue,membership:memberMemory,activeId};
}
// A hint from backup membership, not trusted as server season metadata.
export function suggestedSeasonStart(loaded){
 const starts=[...new Set((loaded.membership?.approvals??[]).filter(a=>a.seasonId===loaded.seasonId).map(a=>a.seasonStart))];
 const n=starts[0];return starts.length===1&&Number.isSafeInteger(n)&&n>0&&n<=Date.parse(loaded.prepared.date)?n:null;
}
export function historyContext(loaded,{start,confirmed}={}){
 if(!confirmed)throw Error('Potwierdź datę początku sezonu i zapisane okresy członkostwa.');
 if(!loaded.seasonId)throw Error('Brak wiarygodnego identyfikatora sezonu.');
 if(loaded.history===null)throw Error(loaded.historyIssue);
 if(loaded.prepared.active&&!loaded.activeId)throw Error('Nie można zidentyfikować aktywnej rozpiski.');
 const now=Date.parse(loaded.prepared.date),seasonStart=typeof start==='number'?start:Date.parse(start);
 const source=normalizeContinuitySource({seasonId:loaded.seasonId,seasonStart,now,walki:loaded.prepared.history,ready:true});
 if(!source)throw Error('Nieprawidłowa data początku sezonu lub brak historii walk.');
 const members=loaded.prepared.data.members,approvals=readMembership({czlonkowie:members,eventMembershipV1:loaded.membership},source);
 if(!approvals.length)throw Error('Brak zgodnych zatwierdzonych okresów członkostwa dla tego sezonu i daty.');
 const fair=eventFairHistory({history:loaded.history,ready:true,source,members,approvals,eventEpoch:loaded.prepared.data.eventData.eventEpoch,activeId:loaded.activeId});
 if(!fair.ready)throw Error(fair.reason||'Nie można zweryfikować historii.');
 return {source,approvals,fair};
}
export function makeComparison(loaded,{mode='neutral',start,confirmed,lastRound=false,receiverIds,donorIds,activeDeckIds,receiveLimits}={}){
 if(!['neutral','history'].includes(mode))throw Error('Nieznany tryb danych.');
 const ctx=mode==='history'?historyContext(loaded,{start,confirmed}):null;
 const data=loaded.prepared.data;
 const prepared=prepareEventPreview({...data,continuity:ctx?{source:ctx.source,approvals:ctx.approvals}:undefined,
  lastRound,strategy:'balanced',receiverIds,donorIds,activeDeckIds,receiveLimits});
 return {data,input:prepared.input,signal:prepared.signal,waitStreak:ctx?clone(ctx.fair.waitStreak):{},history:ctx?{rounds:ctx.fair.rounds,observed:Object.keys(ctx.fair.waitStreak).length,approvals:ctx.approvals.length}:null};
}
export function metrics(snapshot,rows,v1=false){
 const normalized=v1?baselineRows(snapshot.data,snapshot.input,rows):rows;
 const report=eventReport(snapshot.data,snapshot.input,normalized);
 const prepared=snapshot.input.lastRound?0:report.players.filter(p=>[5,6].includes(p.total-p.before)&&p.total-p.after<=4).length;
 return {...report,prepared,rows:normalized};
}
export function rowSignature(rows){
 return JSON.stringify(rows.map(r=>[String(r.donorId),String(r.receiverId),String(r.deckId),String(r.card)]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
}
export function compareReports(prod,candidate){
 const tiers=[...new Set([...prod.score.closedByPriority,...candidate.score.closedByPriority].map(x=>x.priority))].sort((a,b)=>b-a);
 const regressions=tiers.flatMap(priority=>{
  const a=prod.score.closedByPriority.find(t=>t.priority===priority)?.count??0,b=candidate.score.closedByPriority.find(t=>t.priority===priority)?.count??0;
  return b<a?[{priority,loss:a-b}]:[];
 });
 return {same:rowSignature(prod.rows)===rowSignature(candidate.rows),regressions,circles:candidate.circles-prod.circles,sends:candidate.sends-prod.sends};
}
export {eventBaselineParams};
