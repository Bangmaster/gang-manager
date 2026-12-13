import {compareMainImportReadback} from "./smartImport.mjs";
import {compareEventImportReadback} from "./smartImportEvent.mjs";

// Repair is deliberately narrower than import. Only missing previously
// approved gains within an unchanged circle; never arbitrary edits.
const AGE=30*60*1000;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(ok,msg)=>{if(!ok)throw Error("SMART IMPORT REPAIR: "+msg);};
export function repairDeadline(kind,scan){
 const times=kind==="event"?[scan.katalog_przed.data,...scan.gracze.map(p=>p.czas_skanu)]:Object.values(scan.osoby).map(p=>p.czas_skanu);
 const parsed=times.map(Date.parse);
 return parsed.length&&parsed.every(Number.isFinite)?Math.min(...parsed)+AGE:0;
}
export function repairContext(main){
 return main?.eventImportRestoreRevision??null;
}
export function repairCandidates(kind,manifest,report){
 if(!manifest||report?.status!=="mismatch"||!report.mismatches.length||report.mismatches.some(d=>d.kind!=="card"))return [];
 const p=kind==="event"?"posiadaneEvent":"posiadane",d=kind==="event"?"duplikatyEvent":"duplikaty";
 const result=[];
 for(const diff of report.mismatches){
  const slot=manifest.slots.find(c=>c.key===diff.key&&c.id===diff.id);
  const circle=manifest.circles.find(c=>c.id===diff.id);
  if(!slot||!circle||circle.before!==circle.expected||manifest.skipped.some(c=>c.key===diff.key))return [];
  const observed=diff.observed==="BRAK"?[false,false]:diff.observed==="POSIADA"?[true,false]:null;
  if(!observed||!slot.expected)return [];
  const next=[slot.expected,slot.expectedDup],fields=[];
  for(const [i,pole] of [p,d].entries()){
   if(observed[i]===next[i])continue;
   if(!next[i]||!manifest.changes.some(z=>z.pole===pole&&(kind==="event"?z.key===slot.key&&z.value===true:z.klucz===slot.key&&z.wart===true)))return [];
   fields.push(pole);
  }
  if(!fields.length)return [];
  result.push({...diff,fields});
 }
 return result;
}
export function planImportRepair(session,main,event,request,now=Date.now()){
 const {kind,manifest,report,deadline,revision}=session;
 need(kind==="main"||kind==="event","Nieprawidłowa kolekcja.");
 need(Number.isFinite(now)&&Number.isFinite(deadline)&&now<=deadline,"Skan przeterminowany. Wykonaj nowy skan.");
 need(main&&main.aktywnaWymiana==null&&repairContext(main)===revision,"Aktywna wymiana lub zmieniony kontekst przywracania.");
 need(request?.confirmedInGame===true&&Array.isArray(request.keys)&&request.keys.length>0&&new Set(request.keys).size===request.keys.length,"Potwierdź wybrane karty w grze.");
 const fresh=kind==="event"?compareEventImportReadback(manifest,main,event):compareMainImportReadback(manifest,main);
 need(same(fresh,report),"Dane zmieniły się od kontroli. Naprawa zablokowana.");
 const candidates=repairCandidates(kind,manifest,fresh);
 need(candidates.length>0&&request.keys.every(k=>typeof k==="string"&&candidates.some(c=>c.key===k)),"Rozbieżność poza bezpiecznym zakresem naprawy.");
 const changes=candidates.filter(c=>request.keys.includes(c.key)).flatMap(c=>c.fields.map(pole=>({pole,key:c.key})));
 return {changes,cards:request.keys.length};
}

export function createImportRepairSessions(){
 const leases=new Map(),sessions=new Map();
 function begin(kind){const lease={};leases.set(kind,lease);sessions.delete(kind);return lease;}
 function current(kind,lease){return leases.get(kind)===lease;}
 function issue(kind,lease,manifest,report,deadline,revision,now=Date.now()){
  if(!current(kind,lease)||!Number.isFinite(deadline)||now>deadline||!repairCandidates(kind,manifest,report).length)return null;
  const token=Object.freeze({deadline});
  sessions.set(kind,{token,lease,kind,manifest:JSON.parse(JSON.stringify(manifest)),report:JSON.parse(JSON.stringify(report)),deadline,revision});
  return token;
 }
 function peek(kind){return sessions.get(kind);}
 function observe(kind,session,manifest,report){
  if(!session||sessions.get(kind)!==session||!same(session.manifest,manifest))return;
  if(!same(session.report,report))begin(kind);
 }
 function take(kind,token){
  const session=sessions.get(kind);
  if(!session||session.token!==token||!current(kind,session.lease))return null;
  const lease=begin(kind);return {...session,lease};
 }
 return {begin,current,issue,peek,observe,take};
}
