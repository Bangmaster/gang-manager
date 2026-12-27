import {buildWarStatistics} from "../src/warStatistics.mjs";
import {profileWar,profileMember} from "../src/playerProfile.mjs";
import {buildBossAssistant} from "../src/bossAssistant.mjs";
import {buildStrategyContext} from "../src/strategyContext.mjs";
import {smartWarRanking} from "../src/walkiSeason.js";
import {levelStatsFor} from "../src/levelProgress.mjs";
import {przyrostyZWalk} from "../src/raportLogika.js";
import {planWarStrategyChange} from "../src/warStrategy.mjs";
import {timestamp} from "../src/intelligence.mjs";
export const MAX_BACKUP_BYTES=20*1024*1024;
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const reserved=new Set(["__proto__","constructor","prototype","toString","valueOf"]);
// Reused strict parser from the offline EVENT tester; reject escaped duplicates
// and prototype keys rather than silently changing source records.
export function strictJSON(text){
 if(typeof text!=="string"||new TextEncoder().encode(text).length>MAX_BACKUP_BYTES)throw Error("Nieprawidłowy plik lub limit 20 MB.");
 let parsed;try{parsed=JSON.parse(text);}catch{throw Error("Nieprawidłowy JSON.");}
 const stack=[];
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){
   const start=i++;
   for(;i<text.length;i++){if(text[i]==='\\'){i++;continue;}if(text[i]==='"')break;}
   let j=i+1;while(j<text.length&&/\s/.test(text[j]))j++;
   if(text[j]===':'){
    const k=JSON.parse(text.slice(start,i+1)),keys=stack.at(-1);
    if(!(keys instanceof Set)||keys.has(k)||reserved.has(k))throw Error("Powielony lub zabroniony klucz JSON.");
    keys.add(k);
   }
  }else if(c==='{'||c==='['){stack.push(c==='{'?new Set():null);if(stack.length>100)throw Error("Zbyt głęboka struktura JSON.");}
  else if(c==='}'||c===']')stack.pop();
 }
 return parsed;
}
const idOK=v=>((typeof v==="string"&&v.trim()&&v.length<=128)||Number.isSafeInteger(v))&&!reserved.has(String(v));
const nameOK=v=>typeof v==="string"&&v.trim()&&v.length<=200&&!reserved.has(v);
function readHistory(raw){
 if(typeof raw?.historia!=="string")return null;
 try{const h=strictJSON(raw.historia);return Array.isArray(h)&&h.length<=50&&h.every(obj)?h:null;}catch{return null;}
}
export function loadWarBackup(text){
 const raw=strictJSON(text),main=raw?.main,now=timestamp(raw?.data);
 if(raw?.wersja!=="2.0"||typeof raw.data!=="string"||!obj(main)||now===null)throw Error("Wymagany pełny backup FAMILY 2.0 z datą eksportu.");
 if(!Array.isArray(main.czlonkowie)||main.czlonkowie.length<1||main.czlonkowie.length>100||main.czlonkowie.some(m=>!obj(m)||!idOK(m.id)||!nameOK(m.nazwa)))throw Error("Brak prawidłowego składu.");
 if(!Array.isArray(main.walki)||main.walki.length>5000||main.walki.some(w=>obj(w)&&((w.data!=null&&!["string","number"].includes(typeof w.data))||(w.id!=null&&!["string","number"].includes(typeof w.id))||(w.nazwa!=null&&typeof w.nazwa!=="string")||(Array.isArray(w.gracze)&&w.gracze.length>200))))throw Error("Brak historii walk lub przekroczony limit.");
 // Keep entire battle records: dropping flags or fields could hide a conflict.
 // Retain only fields used by the real views; no PIN, chat, backups or archives.
 const data={czlonkowie:main.czlonkowie.map(m=>({id:m.id,nazwa:m.nazwa,krag:m.krag})),walki:main.walki,warStrategyV1:main.warStrategyV1??null};
 if(own(main,"aktywnaWymiana"))data.aktywnaWymiana=main.aktywnaWymiana;else data.aktywnaWymiana={};
 if(Array.isArray(main.talie)&&main.talie.length<=100&&obj(main.posiadane)&&main.talie.every(t=>obj(t)&&idOK(t.id)&&Array.isArray(t.karty)&&t.karty.length<=100&&t.karty.every(k=>obj(k)&&nameOK(k.nazwa)))&&main.czlonkowie.every(m=>m.krag==null||Number.isFinite(m.krag)||typeof m.krag==="string")){data.talie=main.talie;data.posiadane=main.posiadane;}else data.leadershipCollectionReady=false;
 const history=readHistory(raw.historia);
 return {data,now,history,historyReady:history!==null,real:true};
}
export function applyStrategy(loaded,mode){
 if(mode==="saved")return loaded.data;
 if(!["DMG","LVL"].includes(mode))return {...loaded.data,warStrategyV1:["asia","europe"].includes(loaded.data.warStrategyV1?.region)?{version:1,epoch:"LOCAL-SIMULATION",changes:[],region:loaded.data.warStrategyV1.region}:null};
 const times=loaded.data.walki.map(w=>timestamp(w?.data)).filter(t=>t!==null&&t<=loaded.now);
 const at=times.length?Math.min(...times):loaded.now;
 return {...loaded.data,warStrategyV1:{version:1,epoch:"LOCAL-SIMULATION",changes:[{mode,at}],...(["asia","europe"].includes(loaded.data.warStrategyV1?.region)?{region:loaded.data.warStrategyV1.region}:{})}};
}
export function simulateSettings(data,request,role,now){
 const state=data.warStrategyV1??null;
 const anchor=Math.max(now,(state?.changes?.at(-1)?.at??0)+1);
 const result=planWarStrategyChange({main:data,expected:state,expectedRestoreRevision:null,role,now:anchor,newEpoch:"LOCAL-SIMULATION",...request});
 return {state:result.next,now:anchor};
}
export function buildComparison(data,now,ready=true){
 const walki=data.walki,roster=data.czlonkowie,statistics=buildWarStatistics({walki,roster,ready,now});
 const weekly=buildWarStatistics({walki,roster,ready,now,period:"week"});
 const boss=buildBossAssistant({walki,roster,ready,now,statistics});
 const priority=buildStrategyContext({strategyState:data.warStrategyV1,walki,roster,ready,now});
 const range=priority.selection.mode?buildWarStatistics({walki,roster,ready,now,period:"range",from:priority.selection.from,to:now}):null;
 const report=przyrostyZWalk(walki,roster,null,{ready,now,statistics});
 const rankedLVL=smartWarRanking(statistics.wszyscy,"level"),rankedDMG=smartWarRanking(statistics.wszyscy,"damage");
 const forPlayer=name=>{
  const member=profileMember(roster,name);
  if(!member)return {status:"ID",name};
  const recorded=statistics.byName.get(name),level=levelStatsFor(statistics.levelReport,name),profile=profileWar(walki,name,{roster,ready,now,statistics});
  const wLvl=rankedLVL.find(r=>r.g.nazwa===name)?.value??null,cLvl=boss.season.players.find(p=>String(p.id)===String(member.id)&&p.name===name)?.delta??null,pLvl=profile.progress,rLvl=report.delty[name]??null;
  const wDmg=rankedDMG.find(r=>r.g.nazwa===name)?.value??null,pDmg=profile.total;
  const weekWalk=levelStatsFor(weekly.levelReport,name).delta,weekCommand=boss.week.players.find(p=>String(p.id)===String(member.id)&&p.name===name)?.delta??null;
  const row=priority.ranking.find(r=>String(r.id)===String(member.id)&&r.name===name);
  const scopeLevel=range?levelStatsFor(range.levelReport,name):null;
  const evidence=range?.recorded?.members.find(m=>String(m.id)===String(member.id)&&m.name===name);
  const priorityExpected=!range?null:priority.selection.mode==="LVL"?range.levelReport.reason?null:scopeLevel.delta:range.recorded?.excluded?null:evidence?.total??null;
  const issue=statistics.levelReport.reason||level.conflict||statistics.levelReport.unresolvedRows||!ready;
  const same=wLvl===cLvl&&cLvl===pLvl&&pLvl===rLvl&&wDmg===pDmg&&weekWalk===weekCommand&&(row?.value??null)===priorityExpected;
  return {name,status:issue?"HOLD":!same?"DIFF":wLvl===null?"MISSING":level.verified?"MATCH":"PROVISIONAL",wLvl,cLvl,pLvl,rLvl,wDmg,pDmg,weekWalk,weekCommand,level,entries:recorded?.uczestnictwa??0,priorityValue:row?.value??null,priorityExpected,priorityVerified:row?.verified??false,priorityRecorded:range?.byName.get(name)?.damageTotal??null,scopeLevel,issue:statistics.levelReport.reason??(level.conflict?"Konflikt tożsamości/odczytów":statistics.levelReport.unresolvedRows?"Nierozstrzygnięte wiersze walk":null)};
 };
 return {statistics,boss,priority,forPlayer};
}
