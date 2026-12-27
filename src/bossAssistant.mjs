// FAMILY BOSS ASSISTANT: read-only, scoped to current battle season.
import {timestamp} from "./intelligence.mjs";
import {summarize,leadershipAwards} from "./leadership.mjs";
import {weekKey} from "./familyV5.mjs";
import {validLevelRoster,scanLevelBattles,collectLevelPeriod} from "./levelProgress.mjs";

function empty(ready=false,reason="Dane gangu niepotwierdzone."){
 return {ready,reason,players:[],awards:[],total:null,comparable:0,provisional:0,winners:[],battles:0};
}

function periodReport(rows,roster,now,sourceInvalid){
 const scan=collectLevelPeriod(rows,roster,sourceInvalid);
 if(scan.reason)return empty(true,scan.reason+" Ranking wstrzymany.");
 const stats=scan.players.sort((a,b)=>(b.delta??-1)-(a.delta??-1)||String(a.name).localeCompare(String(b.name),"pl"));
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
 const eligible=scan.players.filter(p=>!p.conflict).map(p=>({id:p.id,nazwa:p.name}));
 const awards=(scan.unresolvedRows?[]:leadershipAwards(summarize(scan.evidence,eligible,now))).filter(a=>["don","record","streak","progress"].includes(a.id));
 return {ready:true,reason:null,players:ranked,awards,total:comparable.length?comparable.reduce((s,p)=>s+p.delta,0):null,comparable:comparable.length,provisional:comparable.filter(p=>!p.verified).length,winners,battles:rows.length};
}
export function buildBossAssistant({walki,roster,ready=false,now}={}){
 now=timestamp(now);
 if(!ready||!Array.isArray(walki)||!Array.isArray(roster)||now===null)return {week:empty(),season:empty()};
 if(!validLevelRoster(roster))return {week:empty(true,"Skład do weryfikacji."),season:empty(true,"Skład do weryfikacji.")};
 const scan=scanLevelBattles(walki,now);
 return {
  week:periodReport(scan.rows.filter(b=>weekKey(b.ts)===weekKey(now)),roster,now,scan.invalid),
  season:periodReport(scan.rows,roster,now,scan.invalid)
 };
}
