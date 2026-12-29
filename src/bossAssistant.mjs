// FAMILY BOSS ASSISTANT: read-only, scoped to current battle season.
import {timestamp} from "./intelligence.mjs";
import {recordedAwards} from "./familyRecords.mjs";
import {buildWarStatistics,resolveWarStatistics} from "./warStatistics.mjs";

function empty(ready=false,reason="Dane gangu niepotwierdzone."){
 return {ready,reason,players:[],awards:[],total:null,comparable:0,provisional:0,winners:[],battles:0};
}

function periodReport(snapshot){
 const scan=snapshot.levelReport;
 if(scan.reason)return empty(scan.ready,scan.reason+(scan.ready?" Ranking wstrzymany.":""));
 const stats=[...scan.currentPlayers].sort((a,b)=>(b.delta??-1)-(a.delta??-1)||String(a.name).localeCompare(String(b.name),"pl"));
 let rank=0,previous=null;
 const ranked=stats.map((p,i)=>{
  if(p.delta===null)return {...p,rank:null};
  if(p.delta!==previous)rank=i+1;
  previous=p.delta;
  return {...p,rank};
 });
 const comparable=ranked.filter(p=>p.delta!==null);
 const leaders=ranked.filter(p=>p.rank===1&&p.delta>0);
 const winners=leaders.every(p=>p.verified)?leaders:[];
 // Same first places as Records and FAMILY TIMES. Level growth keeps its own verification.
 const awards=recordedAwards(snapshot,snapshot.source.roster);
 return {ready:true,reason:null,players:ranked,awards,total:comparable.length?comparable.reduce((s,p)=>s+p.delta,0):null,comparable:comparable.length,provisional:comparable.filter(p=>!p.verified).length,winners,battles:scan.rows.length};
}
export function buildBossAssistant({walki,roster,ready=false,now,statistics}={}){
 now=timestamp(now);
 if(!ready||!Array.isArray(walki)||!Array.isArray(roster)||now===null)return {week:empty(),season:empty()};
 const season=resolveWarStatistics(statistics,{walki,roster,ready,now});
 const week=buildWarStatistics({walki,roster,ready,now:season.now,period:"week"});
 return {week:periodReport(week),season:periodReport(season)};
}
