// FAMILY BOSS ASSISTANT: read-only, scoped to current battle season.
import {canonical,timestamp} from "./intelligence.mjs";
import {verifiedBattles,cleanRows,summarize,leadershipAwards} from "./leadership.mjs";
import {weekKey} from "./familyV5.mjs";
import {poziomLiczba} from "./walkiQuality.js";

const key=v=>typeof v==="string"&&v.trim()===v&&v.length?v:Number.isSafeInteger(v)?String(v):null;
const validName=v=>typeof v==="string"&&v.trim()===v&&v.length>0;
const ids=g=>["memberId","identityManualMemberId","identityOverlapMemberId"].filter(k=>g?.[k]!=null).map(k=>key(g[k]));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Prefer the confirmed activity reading; otherwise use confirmed ranking.
// Old records without verification flags are not assumed to be verified.
function level(g){
 const read=(field,flag,manual)=>g[flag]!==true&&(g[flag]===false||g[manual]===true)?poziomLiczba(g[field]):null;
 return read("poziomAkt","poziomAktNiepewny","poziomAktRecznie")??read("poziom","poziomNiepewny","poziomRecznie");
}
function empty(ready=false,reason="Dane gangu niepotwierdzone."){
 return {ready,reason,players:[],awards:[],total:null,comparable:0,battles:0};
}

function periodReport(rows,roster,now,sourceInvalid){
 if(sourceInvalid)return empty(true,"Sprzeczne lub niepełne dane walk. Ranking wstrzymany.");
 const players=roster.map(m=>({id:m.id,name:m.nazwa,points:new Map(),conflict:false}));
 const byName=new Map(),byId=new Map();
 for(const p of players){
  const n=validName(p.name)?canonical(p.name):null,i=key(p.id);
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
   if(!validName(g?.nazwa))continue;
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
   const p=candidates[0],memberId=key(p.id),explicit=ids(g);
   if(p.name!==g.nazwa||explicit.some(i=>i===null||i!==memberId||rawIds.get(i)?.size>1)){
    p.conflict=true;continue;
   }
   if(g.sugestiaNicku||g.konfliktOdczytu||g.duplikatOdczytu)continue;
   valid.push(g);
   const v=level(g);
   if(v===null)continue;
   if(p.points.has(b.ts)&&p.points.get(b.ts)!==v)p.conflict=true;
   else p.points.set(b.ts,v);
  }
  evidence.push({...b.w,gracze:valid});
 }
 const stats=players.map(p=>{
  const points=[...p.points].sort((a,b)=>a[0]-b[0]),first=points[0],last=points.at(-1);
  const corrected=points.some((point,i)=>i>0&&point[1]<points[i-1][1]);
  const reason=p.conflict?"Konflikt tożsamości lub odczytów":corrected?"Spadek LVL · sprawdź korektę":points.length<2?"Za mało pewnych pomiarów":null;
  return {id:p.id,name:p.name,from:first?.[0]??null,to:last?.[0]??null,first:first?.[1]??null,last:last?.[1]??null,samples:points.length,delta:reason?null:last[1]-first[1],reason};
 }).sort((a,b)=>(b.delta??-1)-(a.delta??-1)||String(a.name).localeCompare(String(b.name),"pl"));
 let rank=0,previous=null;
 const ranked=stats.map((p,i)=>{
  if(p.delta===null)return {...p,rank:null};
  if(p.delta!==previous)rank=i+1;
  previous=p.delta;
  return {...p,rank};
 });
 const comparable=ranked.filter(p=>p.delta!==null);
 const eligible=players.filter(p=>!p.conflict).map(p=>({id:p.id,nazwa:p.name}));
 const awards=(unresolvedRows?[]:leadershipAwards(summarize(evidence,eligible,now))).filter(a=>["don","record","streak","progress"].includes(a.id));
 return {ready:true,reason:null,players:ranked,awards,total:comparable.length?comparable.reduce((s,p)=>s+p.delta,0):null,comparable:comparable.length,battles:rows.length};
}
export function buildBossAssistant({walki,roster,ready=false,now}={}){
 if(!ready||!Array.isArray(walki)||!Array.isArray(roster)||timestamp(now)===null)return {week:empty(),season:empty()};
 if(roster.some(m=>!validName(m?.nazwa)||key(m?.id)===null))return {week:empty(true,"Skład do weryfikacji."),season:empty(true,"Skład do weryfikacji.")};
 const scan=verifiedBattles(walki,now),raw=new Map();
 let invalid=scan.invalid;
 for(const w of walki){
  const k=key(w?.id);
  if(k===null)continue;
  if(raw.has(k)&&!same(raw.get(k),w))invalid++;
  else raw.set(k,w);
 }
 return {
  week:periodReport(scan.rows.filter(b=>weekKey(b.ts)===weekKey(now)),roster,now,invalid),
  season:periodReport(scan.rows,roster,now,invalid)
 };
}
