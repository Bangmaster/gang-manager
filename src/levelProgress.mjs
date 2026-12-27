// FAMILY STATISTICS GUARD: shared read-only LVL evidence for the three views.
import {canonical,timestamp} from "./intelligence.mjs";
import {verifiedBattles,cleanRows} from "./leadership.mjs";
import {poziomLiczba} from "./walkiQuality.js";

export const levelKey=v=>typeof v==="string"&&v.trim()===v&&v.length?v:Number.isSafeInteger(v)?String(v):null;
export const validLevelName=v=>typeof v==="string"&&v.trim()===v&&v.length>0;
const ids=g=>["memberId","identityManualMemberId","identityOverlapMemberId"].filter(k=>g?.[k]!=null).map(k=>levelKey(g[k]));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Explicitly uncertain/malformed readings never become measurements. Legacy
// missing flags are observable values, not verified evidence. Prefer verified
// sources (activity then ranking), then legacy sources in the same order.
export function readLevel(g){
 const read=(field,flag,manual,source)=>{
  const value=poziomLiczba(g[field]),f=g[flag];
  if(value===null||(f!==false&&f!==undefined))return null;
  return {value,verified:f===false||g[manual]===true,source};
 };
 const activity=read("poziomAkt","poziomAktNiepewny","poziomAktRecznie","activity");
 const ranking=read("poziom","poziomNiepewny","poziomRecznie","ranking");
 return activity?.verified?activity:ranking?.verified?ranking:activity??ranking;
}
export function emptyLevelStats(reason){
 return {from:null,to:null,first:null,last:null,samples:0,legacy:0,omitted:0,delta:null,verified:false,reason,points:[]};
}
export function scanLevelBattles(walki,now){
 const scan=verifiedBattles(walki,now),raw=new Map();
 let invalid=scan.invalid;
 if(Array.isArray(walki))for(const w of walki){
  const k=levelKey(w?.id);
  if(k===null)continue;
  if(raw.has(k)&&!same(raw.get(k),w))invalid++;
  else raw.set(k,w);
 }
 return {...scan,invalid};
}
export const validLevelRoster=roster=>Array.isArray(roster)&&roster.every(m=>validLevelName(m?.nazwa)&&levelKey(m?.id)!==null);
// Historical scope uses recorded names only, never current IDs or inferred
// aliases. Explicit IDs are still checked across observations and names.
function recordedRoster(rows){
 const names=new Map(),used=new Set();
 for(const b of rows)for(const g of b.w.gracze){
  if(!validLevelName(g?.nazwa))continue;
  if(!names.has(g.nazwa))names.set(g.nazwa,new Set());
  for(const id of ids(g))if(id!==null){names.get(g.nazwa).add(id);used.add(id);}
 }
 let seq=0;
 return [...names].map(([nazwa,keys])=>{
  let id=[...keys][0];
  if(id===undefined){do{id="@recorded:"+seq++;}while(used.has(id));used.add(id);}
  return {id,nazwa};
 });
}
export function collectLevelPeriod(rows,roster,sourceInvalid=0){
 if(sourceInvalid||!validLevelRoster(roster)){
  const reason=sourceInvalid?"Sprzeczne lub niepełne dane walk.":"Skład do weryfikacji.";
  return {reason,players:[],evidence:[],unresolvedRows:0};
 }
 const players=roster.map(m=>({id:m.id,name:m.nazwa,points:new Map(),conflict:false,omitted:0}));
 const byName=new Map(),byId=new Map();
 for(const p of players){
  const n=validLevelName(p.name)?canonical(p.name):null,i=levelKey(p.id);
  if(n===null||i===null){p.conflict=true;continue;}
  const names=byName.get(n)||[];names.push(p);byName.set(n,names);
  const people=byId.get(i)||[];people.push(p);byId.set(i,people);
 }
 for(const candidates of [...byName.values(),...byId.values()])if(candidates.length!==1)candidates.forEach(p=>{p.conflict=true;});
 const evidence=[];let unresolvedRows=0;
 for(const b of rows){
  const clean=cleanRows(b.w),valid=[];unresolvedRows+=clean.invalid;
  const rawNames=new Map(),rawIds=new Map();
  for(const g of b.w.gracze){
   if(!validLevelName(g?.nazwa))continue;
   const n=canonical(g.nazwa),group=rawNames.get(n)||[];group.push(g);rawNames.set(n,group);
   for(const id of ids(g).filter(v=>v!==null)){
    const names=rawIds.get(id)||new Set();names.add(n);rawIds.set(id,names);
    // Explicit ID under a different nickname is not silently joined.
    for(const p of byId.get(id)||[])if(p.name!==g.nazwa)p.conflict=true;
   }
  }
  for(const [n,group] of rawNames)if(group.some(g=>!same(g,group[0])))for(const p of byName.get(n)||[])p.conflict=true;
  for(const g of clean.rows){
   const candidates=byName.get(canonical(g.nazwa))||[];
   if(candidates.length!==1)continue;
   const p=candidates[0],memberId=levelKey(p.id),explicit=ids(g);
   if(p.name!==g.nazwa||explicit.some(i=>i===null||i!==memberId||rawIds.get(i)?.size>1)){
    p.conflict=true;continue;
   }
   if(g.sugestiaNicku||g.konfliktOdczytu||g.duplikatOdczytu){p.omitted++;continue;}
   valid.push(g);
   const v=readLevel(g);
   if(v===null){p.omitted++;continue;}
   const prior=p.points.get(b.ts);
   if(prior&&prior.value!==v.value)p.conflict=true;
   else if(!prior||(!prior.verified&&v.verified))p.points.set(b.ts,{...v,ts:b.ts,data:b.w.data});
  }
  evidence.push({...b.w,gracze:valid});
 }
 const stats=players.map(p=>{
  const points=[...p.points.values()].sort((a,b)=>a.ts-b.ts),first=points[0],last=points.at(-1);
  const corrected=points.some((point,i)=>i>0&&point.value<points[i-1].value);
  if(p.conflict)return {id:p.id,name:p.name,conflict:true,...emptyLevelStats("Konflikt tożsamości lub odczytów")};
  const reason=corrected?"Spadek LVL · sprawdź korektę":points.length<2?"Za mało pomiarów":null;
  const legacy=points.filter(v=>!v.verified).length;
  return {id:p.id,name:p.name,conflict:false,from:first?.ts??null,to:last?.ts??null,first:first?.value??null,last:last?.value??null,samples:points.length,legacy,omitted:p.omitted,delta:reason?null:last.value-first.value,verified:!reason&&legacy===0,reason,points};
 });
 return {reason:null,players:stats,evidence,unresolvedRows};
}
// Season consumers share exactly the same raw-battle and identity gates.
// Former players/archives can be inspected separately as recorded history.
export function buildLevelSeason({walki,roster,now=Date.now(),ready=true,includeRecorded=false}={}){
 const result=new Map();
 const ts=timestamp(now);
 if(!ready||!Array.isArray(walki)||ts===null)return {players:result,reason:"Dane gangu niepotwierdzone."};
 const scan=scanLevelBattles(walki,ts);
 const current=roster==null?recordedRoster(scan.rows):roster;
 const report=collectLevelPeriod(scan.rows,current,scan.invalid);
 for(const p of report.players)result.set(p.name,p);
 if(includeRecorded&&roster!=null&&!report.reason){
  const historical=collectLevelPeriod(scan.rows,recordedRoster(scan.rows),scan.invalid);
  for(const p of historical.players)if(!result.has(p.name))result.set(p.name,p);
 }
 return {players:result,reason:report.reason};
}
export function levelStatsFor(report,name){
 return report.players.get(name)??emptyLevelStats(report.reason??"Za mało pomiarów");
}
const dates=new Intl.DateTimeFormat("pl-PL",{timeZone:"Europe/Warsaw",day:"2-digit",month:"2-digit",year:"numeric"});
export function levelStatsNote(s){
 if(!s)return "";
 const range=s.from!==null?[dates.format(s.from)+(s.from===s.to?"":" – "+dates.format(s.to)),s.samples+" pom."]:[];
 return [s.reason,...range,s.legacy?s.legacy+" bez flagi":null,s.omitted?"pominięto "+s.omitted:null].filter(Boolean).join(" · ");
}
export const levelProvisional=s=>Boolean(s&&s.delta!==null&&!s.verified);
