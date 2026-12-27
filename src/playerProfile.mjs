import {resolveWarStatistics} from "./warStatistics.mjs";
import {frekwencjaDane} from "./walkiQuality.js";
import {levelStatsFor} from "./levelProgress.mjs";
import {seasonReward,unknownReward} from "./circleRewards.mjs";

// Exact identity only, no fuzzy or historical nickname merge.
export function profileMember(roster,name){
 const matches=roster.filter(c=>c.nazwa===name);
 return matches.length===1&&roster.filter(c=>c.id===matches[0].id).length===1?matches[0]:null;
}
export function profileWar(walki,name,{roster,ready=true,now=Date.now(),statistics}={}){
 const snapshot=resolveWarStatistics(statistics,{walki,roster,ready,now});
 const rows=snapshot.rows,g=snapshot.byName.get(name);
 const history=rows.flatMap(w=>{const entry=w.gracze.find(x=>x.nazwa===name);return entry?.damageKnown?[{id:w.id,data:w.data,name:w.nazwa,damage:entry.obrazenia}]:[];});
 const levelStats=levelStatsFor(snapshot.levelReport,name);
 return {entries:g?.uczestnictwa??0,seasonBattles:rows.length,total:g?.damageTotal??null,
  average:g?.damageSamples?g.obrazeniaLacznie/g.damageSamples:null,
  record:history.length?Math.max(...history.map(x=>x.damage)):null,shields:g?.tarczeLacznie??null,
  attendance:frekwencjaDane(g??{},rows.length),level:levelStats.last,levelDate:levelStats.points.at(-1)?.data??null,
  progress:levelStats.delta,levelStats,history:history.slice(-7)};
}
export function profileCollection(member,talie,posiadane,duplikaty,event){
 const circle=(event?member.kragEvent:member.krag)||1;
 const closed=talie.filter(t=>t.karty.length>0&&t.karty.every(k=>posiadane[member.id+"_"+t.id+"_"+k.nazwa]));
 const total=talie.reduce((s,t)=>s+t.karty.length,0);
 const owned=talie.reduce((s,t)=>s+t.karty.filter(k=>posiadane[member.id+"_"+t.id+"_"+k.nazwa]).length,0);
 const duplicates=talie.reduce((s,t)=>s+t.karty.filter(k=>duplikaty[member.id+"_"+t.id+"_"+k.nazwa]).length,0);
 return {circle,closed:closed.length,decks:talie.length,total,owned,duplicates,pct:total?Math.round(100*owned/total):null,ammo:closed.reduce((s,t)=>s+seasonReward(t,circle,event),0),ammoIncomplete:closed.some(t=>unknownReward(t,circle,event))};
}
// Sender confirmations, not card delivery receipts. Latest archive per session.
export function profileExchanges(history,name){
 const seen=new Set();let assigned=0,confirmed=0,unknown=0;
 const ordered=[...history].sort((a,b)=>(Number(b.id)||0)-(Number(a.id)||0));
 for(const row of ordered){
  const key=row.idRozpiski??row.data??row.id;
  if(key==null||seen.has(String(key)))continue;
  seen.add(String(key));
  if(!Array.isArray(row.wymiany)||!row.wymiany.some(w=>w.od===name))continue;
  assigned++;
  if(!row.potwierdzone||typeof row.potwierdzone!=="object"||Array.isArray(row.potwierdzone)){unknown++;continue;}
  if(Object.prototype.hasOwnProperty.call(row.potwierdzone,name)&&row.potwierdzone[name]===true)confirmed++;
 }
 const known=assigned-unknown;
 return {assigned,confirmed,unknown,known,pct:known?Math.round(100*confirmed/known):null};
}
