import {leadershipCollection} from "./leadership.mjs";
import {collectorAwards,recordedAwards} from "./familyRecords.mjs";
import {resolveWarStatistics} from "./warStatistics.mjs";
import {buildStrategyAwareIntelligence as buildIntelligence} from "./strategyContext.mjs";
const object=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const name=v=>typeof v==="string"&&v.trim().length>0;
const canonical=v=>v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ł/g,"l");
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export const commandLeader=user=>user?.rola==="admin"||user?.rola==="zastepca";
export const commandStartTab=(user,active)=>commandLeader(user)?"command":active?"aktywna":"dane";
const routes={trade:["aktywna"],intel:["raport","intelligence"],war:["walki","history"],league:["walki","liga"],addWar:["walki"],gangs:["gangi"],members:["czlonkowie"],cards:["dane"],achievements:["osiagniecia"],calendar:["testy","kalendarz"],announcement:["testy","push"],generate:["wynikV4"],legacy:["testy","dashboard"]};
export function commandRoute(user,key){return commandLeader(user)&&own(routes,key)?routes[key].slice():null;}
export function commandTrade(active){
 if(active==null)return {state:"none",total:0,confirmed:0,pending:0,unknown:0};
 if(!object(active)||!Array.isArray(active.wymiany)||active.wymiany.some(w=>!object(w)||!name(w.od)))return {state:"unknown",total:null,confirmed:null,pending:null,unknown:null};
 const assigned=[...new Set(active.wymiany.map(w=>w.od))];
 if(!object(active.potwierdzone))return {state:"unknown",total:assigned.length,confirmed:0,pending:0,unknown:assigned.length};
 const keys=Object.keys(active.potwierdzone);let confirmed=0,pending=0,unknown=0;
 for(const n of assigned){
  if(assigned.some(x=>x!==n&&canonical(x)===canonical(n))||keys.some(x=>x!==n&&canonical(x)===canonical(n))){unknown++;continue;}
  const val=own(active.potwierdzone,n)?active.potwierdzone[n]:false;
  if(val===true)confirmed++;else if(val===false)pending++;else unknown++;
 }
 return {state:unknown?"unknown":assigned.length&&confirmed===assigned.length?"complete":"active",total:assigned.length,confirmed,pending,unknown};
}
export function commandWars(walki,now){
 const empty={valid:false,latest:null,results:[],wins:0,losses:0,undetermined:0};
 if(!Array.isArray(walki)||!Number.isFinite(now))return empty;
 const seen=new Map();
 for(const w of walki){
  if(!object(w)||!["number","string"].includes(typeof w.id)||String(w.id).trim()===""||!Array.isArray(w.gracze))return empty;
  const ts=typeof w.data==="string"&&w.data.trim()?Date.parse(w.data):typeof w.data==="number"?w.data:NaN;
  if(!Number.isFinite(ts)||ts>now)return empty;
  const key=String(w.id),prev=seen.get(key);
  if(prev&&JSON.stringify(prev.w)!==JSON.stringify(w))return empty;
  seen.set(key,{w,ts});
 }
 const rows=[...seen.values()].sort((a,b)=>b.ts-a.ts||String(a.w.id).localeCompare(String(b.w.id)));
 const latest=rows.find(x=>x.w.wazna===true);
 let inspection=null;
 if(latest){
  const names=new Set();let unknown=0,conflict=false;
  for(const g of latest.w.gracze){
   if(!object(g)||!name(g.nazwa)||names.has(canonical(g.nazwa))){conflict=true;continue;}
   names.add(canonical(g.nazwa));
   if(g.bylNaWalce!==true&&g.bylNaWalce!==false&&g.bylNaWalce!=="U")unknown++;
  }
  inspection={id:latest.w.id,label:latest.w.nazwa||"Ważna walka",unknown,conflict};
 }
 const results=rows.slice(0,10).map(({w})=>w.wygrana===true?"W":w.wygrana===false?"P":"?");
 return {valid:true,latest:inspection,results,wins:results.filter(x=>x==="W").length,losses:results.filter(x=>x==="P").length,undetermined:results.filter(x=>x==="?").length};
}
export function buildCommandCenter({data,history,statusOnline,gangReady=false,historyReady=false,now,statistics}={}){
 const alerts=[],add=(id,level,title,detail,route)=>alerts.push({id,level,title,detail,route});
 const roster=Array.isArray(data?.czlonkowie)?data.czlonkowie:[];
 const ready=gangReady===true&&Array.isArray(data?.czlonkowie)&&Array.isArray(data?.walki)&&Number.isFinite(now);
 const trade=ready?commandTrade(data.aktywnaWymiana):null,wars=ready?commandWars(data.walki,now):null;
 if(!ready)add("gang","warning","Dane gangu niepotwierdzone","Poczekaj na synchronizację. Nie oceniaj stanu rozpiski ani walk.","cards");
 else {
  if(trade.state==="unknown")add("trade-data","warning","Rozpiska do weryfikacji","Brak jednoznacznych danych potwierdzeń.","trade");
  if(trade.pending>0)add("trade","warning","Wymiana w toku",trade.pending+" nadawców bez potwierdzenia sesji.","trade");
  if(trade.state==="complete")add("trade-complete","info","Potwierdzenia zebrane",trade.confirmed+"/"+trade.total+" nadawców. Potwierdzenie nie dowodzi dostawy.","trade");
  if(!wars.valid)add("war-data","warning","Dane walk do weryfikacji","Niepełne lub sprzeczne zapisy.","war");
  else if(wars.latest&&(wars.latest.unknown||wars.latest.conflict))add("war","urgent","Ważna walka do kontroli",wars.latest.label+" · "+(wars.latest.conflict?"sprzeczne wpisy":wars.latest.unknown+" zapisanych statusów nieustalonych")+".","war");
 }
 const intel=buildIntelligence({strategyState:data?.warStrategyV1,roster,walki:data?.walki,history,active:data?.aktywnaWymiana,ready:ready&&historyReady===true,now});
 if(!intel.ready||intel.issues.length)add("intel-data","warning","INTELLIGENCE · dane do kontroli",intel.issues[0]||"Dane niepotwierdzone.","intel");
 if(intel.ready){
  for(const [key,level,title] of [["priority","warning","Do rozmowy"],["support","warning","Do wsparcia"],["guardian","warning","Do weryfikacji"],["recognition","info","Wyróżnienia"]]){
   const count=intel.groups[key].length;if(count)add("intel-"+key,level,"INTELLIGENCE · "+title,count+" graczy w kategorii.","intel");
  }
 }
 const online=ready&&object(statusOnline)?[...new Set(roster.filter(m=>name(m?.nazwa)&&Number.isFinite(statusOnline[m.nazwa])&&now-statusOnline[m.nazwa]>=0&&now-statusOnline[m.nazwa]<90000).map(m=>m.nazwa))].length:null;
 let collection=null;
 if(ready&&roster.every(m=>object(m)&&m.id!=null)&&Array.isArray(data.talie)&&object(data.posiadane)&&data.talie.every(t=>object(t)&&Array.isArray(t.karty)&&t.karty.every(k=>name(k?.nazwa)))){
  const total=roster.length*data.talie.reduce((n,t)=>n+t.karty.length,0);
  if(total>0){const owned=roster.reduce((n,m)=>n+data.talie.reduce((s,t)=>s+t.karty.filter(k=>data.posiadane[m.id+"_"+t.id+"_"+k.nazwa]===true).length,0),0);collection={owned,total,pct:100*owned/total};}
 }
 if(ready){
  const talie=data.leadershipCollectionReady===false?null:data.talie,posiadane=data.leadershipCollectionReady===false?null:data.posiadane;
  const awards=[...recordedAwards(resolveWarStatistics(statistics,{walki:data.walki,roster,ready:true,now}),roster),...collectorAwards(talie,roster,posiadane)];
  const don=awards.filter(a=>a.id==="don").map(a=>a.name);
  if(awards.length)add("leadership-awards","info","HALL OF FAME",(don.length?"Don Family: "+don.slice(0,2).join(", ")+(don.length>2?" +"+(don.length-2):"")+". ":"")+"Wyróżnienia sezonu: "+awards.length+".","achievements");
  const near=leadershipCollection(talie,roster,posiadane)?.stats.filter(m=>m.nearest?.missing===1)||[];
  if(near.length)add("leadership-near","info","Szansa na zamknięcie talii",near.length+" graczy potrzebuje jednej karty do najbliższej talii.","cards");
 }
 const rank={urgent:0,warning:1,info:2};alerts.sort((a,b)=>rank[a.level]-rank[b.level]);
 return {ready,roster:ready?roster.length:null,online,trade,wars,collection,alerts,attention:alerts.filter(x=>x.level!=="info").length};
}
