// FAMILY V6: deterministic scenarios and local research. No Firebase, RNG prediction or player identity inference.
export const MULTIPLIERS=Object.freeze([1,2,3,5,10,15,25,30,50,100,250,500]);
export const MODES=Object.freeze({walki:"Walki",kartel:"Kartel",bank:"Bank"});
export const STUDIES=Object.freeze(["SPIN","DAMAGE","AMMO","EVENT","EQUIPMENT","XP","SERIES","DEFENCE"]);
export const SYMBOLS=Object.freeze({unknown:"Nieznany",empty:"Pusty",attack:"Atak",critical:"Krytyk",event:"Event",ammo:"Ammo",cash:"Forsa",gift:"Prezent",partial:"Częściowy atak",other:"Inny"});
export const HITS=Object.freeze({unknown:"Nieznany",none:"Brak trafienia",normal:"Zwykły atak",critical:"Krytyk",super:"Superatak",supercritical:"Superkrytyk"});
export const SERIES=Object.freeze({unknown:"Nieznana",off:"Wyłączona",on:"Aktywna"});
export const SHIELDS=Object.freeze({unknown:"Nieznane",none:"Brak kamizelki",blocked:"Blokada",pierced:"Przebicie"});
export const YESNO=Object.freeze({unknown:"Nieznane",no:"Nie",yes:"Tak"});
export const RESEARCH_KEY="family_v6_research_v1";
export const MAX_ROWS=5000,MAX_SESSIONS=100,MAX_BYTES=2_000_000;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=o=>o!==null&&typeof o==="object"&&!Array.isArray(o);
const fail=m=>{throw Error(m);};
const finite=(v,min=0,max=1e9,integer=true)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max&&(!integer||Number.isSafeInteger(v));
const has=(o,v)=>typeof v==="string"&&own(o,v);
const exact=(o,keys)=>plain(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
export const canResearch=user=>user?.rola==="admin";
export const allowedMultipliers=mode=>has(MODES,mode)?MULTIPLIERS.filter(m=>mode!=="walki"||m<=100):[];
export const validModeMultiplier=(mode,m)=>allowedMultipliers(mode).includes(m);
export function optionalNumber(raw,{min=0,max=1e9,integer=true}={}){
 if(raw===""||raw===null||raw===undefined)return null;
 if(typeof raw!=="string"&&typeof raw!=="number")return null;
 if(typeof raw==="string"&&!/^[+-]?(?:\d+)(?:[.,]\d+)?$/.test(raw.trim()))return null;
 const n=typeof raw==="string"?Number(raw.trim().replace(",",".")):raw;
 return finite(n,min,max,integer)?n:null;
}
export function damageScenario({mode,multiplier,attack,critical,ammo=null,seriesBonus=0,unblocked=true}={}){
 if(!validModeMultiplier(mode,multiplier))return null;
 const spins=finite(ammo)?Math.floor(ammo/multiplier):null;
 const value=(n,superHit)=>unblocked===true&&finite(n)&&finite(seriesBonus,0,1000,false)?n*multiplier*(superHit?2:1)*(1+seriesBonus/100):null;
 return {normal:value(attack,false),critical:value(critical,false),super:value(attack,true),supercritical:value(critical,true),spins};
}
export function eventScenario({mode,multiplier,current,target}={}){
 if(!validModeMultiplier(mode,multiplier))return null;
 const missing=finite(current)&&finite(target)?Math.max(0,target-current):null;
 const progress=missing===null?null:target===0?100:Math.min(100,current/target*100);
 return {missing,progress,points:[0,multiplier,2*multiplier,10*multiplier],observed:[true,multiplier===100,multiplier===100||multiplier===250,multiplier===100]};
}
// Current member self-lookup: exact name and unique typed ID; no privilege inferred from roster.
export function ownDossier(roster,user,ready){
 if(!ready||!Array.isArray(roster)||typeof user?.login!=="string"||!user.login.trim())return null;
 const rows=roster.filter(m=>m?.nazwa===user.login);
 if(rows.length!==1)return null;
 const id=rows[0].id;
 if(!((typeof id==="string"&&id.trim())||(typeof id==="number"&&Number.isSafeInteger(id))))return null;
 if(roster.filter(m=>String(m?.id)===String(id)).length!==1)return null;
 return rows[0];
}
const str=(v,max=100)=>typeof v==="string"&&v.length<=max&&Array.from(v).every(ch=>ch.charCodeAt(0)>=32&&ch.charCodeAt(0)!==127);
const time=v=>finite(v,1,8.64e15);
const ctxKeys=["mode","multiplier","study","gameVersion","eventName","level","equipment","series","target"];
const rowKeys=["at","symbols","hit","damage","points","gross","refund","won","before","after","cash","otherAmmo","shield","counter","series"];
const sessionKeys=["id","context","started","ended","paused","rows"];
const validContext=c=>exact(c,ctxKeys)&&validModeMultiplier(c.mode,c.multiplier)&&STUDIES.includes(c.study)&&str(c.gameVersion)&&str(c.eventName)&&str(c.equipment,200)&&str(c.target)&&has(SERIES,c.series)&&(c.level===null||finite(c.level,1));
const nullable=(v,min=0)=>v===null||finite(v,min);
const validRow=r=>exact(r,rowKeys)&&time(r.at)&&Array.isArray(r.symbols)&&r.symbols.length===3&&r.symbols.every(x=>has(SYMBOLS,x))&&has(HITS,r.hit)&&["damage","points","gross","refund","won","before","after","cash"].every(k=>nullable(r[k]))&&nullable(r.otherAmmo,-1e9)&&has(SHIELDS,r.shield)&&has(YESNO,r.counter)&&has(SERIES,r.series);
const validSession=(s,active)=>exact(s,sessionKeys)&&finite(s.id,1,MAX_SESSIONS)&&validContext(s.context)&&time(s.started)&&typeof s.paused==="boolean"&&(active?s.ended===null:time(s.ended)&&s.ended>=s.started&&!s.paused)&&Array.isArray(s.rows)&&s.rows.length<=MAX_ROWS&&s.rows.every((r,i)=>validRow(r)&&r.at>=s.started&&(active||r.at<=s.ended)&&(!i||r.at>=s.rows[i-1].at));
export const emptyResearch=()=>({version:1,nextId:1,active:null,history:[]});
export function validResearch(s){
 if(!exact(s,["version","nextId","active","history"])||s.version!==1||!finite(s.nextId,1,MAX_SESSIONS+1)||!Array.isArray(s.history)||s.history.length>MAX_SESSIONS||!(s.active===null||validSession(s.active,true))||!s.history.every(x=>validSession(x,false)))return false;
 const sessions=[...s.history,...(s.active?[s.active]:[])];
 return sessions.length<=MAX_SESSIONS&&s.nextId===sessions.length+1&&sessions.every((x,i)=>x.id===i+1)&&sessions.reduce((n,x)=>n+x.rows.length,0)<=MAX_ROWS;
}
export function decodeResearch(raw){
 if(raw===null)return emptyResearch();
 if(typeof raw!=="string"||raw.length>MAX_BYTES)fail("Nie można odczytać lokalnych badań. Zachowano oryginalny zapis.");
 let s;try{s=JSON.parse(raw);}catch{fail("Uszkodzony zapis badań. Zachowano oryginał.");}
 if(!validResearch(s))fail("Niezgodny format badań. Zachowano oryginał.");
 return s;
}
export const rowCount=s=>s.history.reduce((n,x)=>n+x.rows.length,0)+(s.active?.rows.length??0);
const requireAdmin=user=>{if(!canResearch(user))fail("Laboratorium tylko dla administratora.");};
export function researchTransition(s,action,user,now=Date.now()){
 requireAdmin(user);
 if(!validResearch(s)||!plain(action)||!time(now))fail("Nieprawidłowy stan badań.");
 const a=s.active;
 const clock=a?Math.max(now,a.started,a.rows.at(-1)?.at??a.started):now;
 switch(action.type){
  case "start":{
   if(a)fail("Najpierw zakończ bieżącą próbę.");
   if(s.nextId>MAX_SESSIONS||rowCount(s)>=MAX_ROWS)fail("Osiągnięto limit lokalnych badań. Nie usunięto żadnej historii.");
   if(!validContext(action.context))fail("Popraw warunki próby.");
   return {...s,nextId:s.nextId+1,active:{id:s.nextId,context:{...action.context},started:clock,ended:null,paused:false,rows:[]}};
  }
  case "pause":
   if(!a||a.paused)fail("Brak aktywnej próby.");
   return {...s,active:{...a,paused:true}};
  case "resume":
   if(!a||!a.paused)fail("Próba nie jest wstrzymana.");
   return {...s,active:{...a,paused:false}};
  case "finish":
   if(!a)fail("Brak próby do zakończenia.");
   return {...s,active:null,history:[...s.history,{...a,paused:false,ended:clock}]};
  case "add":{
   if(!a||a.paused)fail("Najpierw rozpocznij lub wznów próbę.");
   if(rowCount(s)>=MAX_ROWS)fail("Osiągnięto limit losowań. Zakończenie próby nadal jest możliwe.");
   const r={...action.row,at:clock};
   if(!validRow(r))fail("Popraw wartości losowania.");
   return {...s,active:{...a,rows:[...a.rows,{...r,symbols:[...r.symbols]}]}};
  }
  case "undo":
   if(!a||a.paused||!a.rows.length)fail("Brak wpisu do cofnięcia.");
   return {...s,active:{...a,rows:a.rows.slice(0,-1)}};
  default:fail("Nieznana operacja badań.");
 }
}
export function readResearch(storage,user){
 requireAdmin(user);
 const raw=storage.getItem(RESEARCH_KEY);
 return {raw,state:decodeResearch(raw)};
}
// Compare before writing and verify readback. This isn't an atomic multi-tab lock.
export function writeResearch(storage,previousRaw,next,user){
 requireAdmin(user);
 if(!validResearch(next))fail("Nieprawidłowy zapis.");
 const raw=JSON.stringify(next);
 if(raw.length>MAX_BYTES)fail("Brak miejsca w limicie lokalnego zapisu. Historia pozostaje bez zmian.");
 if(storage.getItem(RESEARCH_KEY)!==previousRaw)fail("Zapis zmienił się w innej karcie. Wczytaj dane ponownie.");
 storage.setItem(RESEARCH_KEY,raw);
 if(storage.getItem(RESEARCH_KEY)!==raw)fail("Nie udało się potwierdzić zapisu. Wczytaj dane ponownie.");
 return {raw,state:next};
}
export function summarizeResearch(session){
 const rows=session?.rows??[];
 const complete=rows.filter(r=>r.symbols.every(x=>x!=="unknown")).length;
 const conflict=r=>{
  if(r.symbols.includes("unknown")||r.hit==="unknown"||r.hit==="none")return false;
  const expected=r.hit==="normal"||r.hit==="super"?"attack":"critical";
  return !r.symbols.every(x=>x===expected);
 };
 const conflicts=rows.filter(conflict).length;
 const knownRows=rows.filter(r=>r.hit!=="unknown"&&!conflict(r));
 const known=knownRows.length;
 const critical=knownRows.filter(r=>r.hit==="critical"||r.hit==="supercritical").length;
 const normal=knownRows.filter(r=>r.hit==="normal"||r.hit==="super").length;
 const supercritical=knownRows.filter(r=>r.hit==="supercritical").length;
 const superattack=knownRows.filter(r=>r.hit==="super").length;
 const sumKnown=k=>({count:rows.filter(r=>r[k]!==null).length,value:rows.reduce((n,r)=>n+(r[k]??0),0)});
 return {total:rows.length,complete,known,conflicts,critical,normal,supercritical,superattack,
  gross:sumKnown("gross"),refund:sumKnown("refund"),won:sumKnown("won"),
  assumedGross:session?rows.length*session.context.multiplier:0};
}
