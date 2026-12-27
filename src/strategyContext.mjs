import {buildWarStatistics} from "./warStatistics.mjs";
import {readWarStrategy} from "./warStrategy.mjs";
import {buildIntelligence,INTEL_RULES} from "./intelligence.mjs";
import {recentWarTrend} from "./walkiSeason.js";

const DAY=86400000;
function evidence(snapshot,mode){
 const report=snapshot.levelReport;
 if(report.reason)return [];
 if(mode==="DMG")return snapshot.recorded?.excluded?[]:(snapshot.recorded?.members??[]).map(m=>{
  const guard=snapshot.guarded?.members.find(g=>g.id===m.id),level=report.currentPlayers.find(g=>g.id===m.id);
  const contested=level?.omittedDetails.some(d=>d.reason==="identity-suggestion")||report.evidence.some(w=>w.gracze.some(g=>g.nazwa===m.name&&g.konfliktOdczytu));
  return {id:m.id,name:m.name,value:m.total,verified:!report.unresolvedRows&&!!guard&&!m.invalid&&!guard.invalid&&!contested,samples:m.points.length,
   points:m.invalid||contested||report.unresolvedRows?[]:m.points.map(p=>({id:p.id,ts:p.ts,label:p.label,obr:p.damage}))};
 });
 return report.currentPlayers.map(m=>({id:m.id,name:m.name,value:m.delta,verified:m.verified&&!report.unresolvedRows,samples:m.samples,points:m.delta!==null&&!report.unresolvedRows&&!m.omitted&&!m.points.some(p=>p.contested)?m.points:[]}));
}
function performance(row,mode){
 const points=row.points.slice(-INTEL_RULES.trendSample);
 let trend=null;
 if(points.length===6){
  if(mode==="DMG")trend=recentWarTrend({historiaObr:points.map(p=>({data:p.ts,obr:p.obr}))});
  else {
   const rate=(a,b)=>(b.value-a.value)/(b.ts-a.ts)*DAY;
   const before=rate(points[0],points[2]),after=rate(points[3],points[5]);
   if(Number.isFinite(before)&&before>0&&Number.isFinite(after))trend=100*(after/before-1);
  }
 }
 return {trend,metric:mode,qualityWarning:!row.verified,damage:mode==="DMG"?points:[],levels:mode==="LVL"?points:[]};
}
export function buildStrategyContext({strategyState,walki,roster,ready=true,now}={}){
 const selection=readWarStrategy(strategyState,now,ready),brief=new Map();
 if(!selection.mode)return {selection,ranking:[],leaders:[],brief,from:null};
 const from=Math.max(selection.from,now-INTEL_RULES.days*DAY);
 const range=start=>buildWarStatistics({walki,roster,ready,now,period:"range",from:start,to:now});
 const selected=range(selection.from);
 const rows=evidence(selected,selection.mode);
 const ranking=rows.filter(r=>r.value!==null).sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name));
 const top=ranking[0]?.value;
 const tied=ranking.filter(r=>r.value===top);
 // Incomplete or ambiguous evidence cannot be used to award a title.
 const leaders=top>0&&rows.length>0&&rows.every(r=>r.value!==null&&r.verified)&&tied.every(r=>r.verified&&r.samples>=(selection.mode==="DMG"?3:2))?tied.map(r=>r.name):[];
 for(const row of evidence(from===selection.from?selected:range(from),selection.mode))brief.set(String(row.id),performance(row,selection.mode));
 return {selection,ranking,leaders,brief,from};
}
export function buildStrategyAwareIntelligence(options={}){
 const performance=buildStrategyContext(options);
 return buildIntelligence({...options,performance});
}
