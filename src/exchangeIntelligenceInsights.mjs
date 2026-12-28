// EXCHANGE INTELLIGENCE 2.0 — pure advisory analytics on the public archive.
// Never imports the exchange engines, reads storage, or performs a request.
import {normalizeExchangeSummary,summarizeExchanges} from './exchangeIntelligenceMetrics.mjs';
import {normalizeArchiveDetails} from './exchangeIntelligenceDetails.mjs';

const CORE=['roundId','kind','seasonId','eventEpoch','publishedAt','closedAt','plan','final'];
const ALGORITHMS=new Set(['v1','v3','v4','event-v4']);
const STRATEGIES=new Set(['balanced','max-profit','fair-play']);
const token=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=200;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const total=(rows,f)=>rows.reduce((n,r)=>n+f(r),0);
const core=r=>Object.fromEntries(CORE.map(k=>[k,r?.[k]]));
const plan=(p,base)=>normalizeExchangeSummary({...base,plan:p})?.plan??null;
const normalizeRecord=raw=>{
 if(!object(raw))return null;
 const base=normalizeExchangeSummary(core(raw));
 if(!base||base.publishedAt>8640000000000000||base.closedAt>8640000000000000)return null;
 const algorithm=ALGORITHMS.has(raw.algorithm)?raw.algorithm:null;
 const a=plan(raw.comparison?.v1,base),b=plan(raw.comparison?.v4,base);
 const compatible=algorithm==='v1'||algorithm===(base.kind==='event'?'event-v4':'v4');
 const comparison=compatible&&a&&b&&base.plan&&equal(algorithm==='v1'?a:b,base.plan)?{v1:a,v4:b}:null;
 return {...base,algorithm,strategy:STRATEGIES.has(raw.strategy)?raw.strategy:null,
  buildId:typeof raw.buildId==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(raw.buildId)?raw.buildId:null,
  serverSha:typeof raw.serverSha==='string'&&/^[a-f0-9]{40}$/i.test(raw.serverSha)?raw.serverSha.toLowerCase():null,
  comparison,details:normalizeArchiveDetails(raw.details,base,comparison,algorithm)};
};

// Validate and quarantine conflicting round IDs across the entire input BEFORE
// type/period selection. Canonical field order avoids false duplicate conflicts.
export function prepareInsightRecords(raw){
 const groups=new Map(),records=[];let invalid=0,duplicates=0,conflicts=0;
 for(const row of Array.isArray(raw)?raw:[]){
  if(!token(row?.roundId)){invalid++;continue;}
  const normalized=normalizeRecord(row);
  if(!normalized)invalid++;
  const group=groups.get(row.roundId)||[];group.push(normalized);groups.set(row.roundId,group);
 }
 for(const group of groups.values()){
  const first=group[0];
  if(!first||group.some(r=>!equal(first,r))){if(group.length>1)conflicts++;continue;}
  duplicates+=group.length-1;records.push(first);
 }
 records.sort((a,b)=>b.publishedAt-a.publishedAt||a.roundId.localeCompare(b.roundId));
 return {records,invalid,duplicates,conflicts};
}
export function selectInsightRecords(prepared,{kind,period,seasonId}){
 const rows=prepared.records.filter(r=>r.kind===kind);
 return period==='season'?(seasonId?rows.filter(r=>r.seasonId===seasonId):[]):rows.slice(0,period==='7'?7:30);
}

const descriptors=[
 ['ammo','AMMO','ammo','Zbadaj domykanie wysoko nagradzanych talii na identycznych wejściach.'],
 ['circles','Kręgi','count','Sprawdź, czy alternatywny wariant może domknąć więcej kręgów bez utraty innych korzyści.'],
 ['decks','Talie','count','Sprawdź priorytety domykania talii i koszt zmiany w innych metrykach.'],
 ['receivers','Odbiorcy','count','Sprawdź rozkład kart i możliwość objęcia większej liczby odbiorców.'],
 ['prepared','Przygotowane do 4 braków','count','Sprawdź, czy warto zwiększyć przygotowania do następnej wymiany bez utraty bieżących korzyści.'],
 ['sends','Wysyłki','count','Sprawdź dostępne legalne przydziały; więcej wysyłek nie zawsze oznacza większe nagrody.'],
 ['targets','Spełnione ręczne cele','count','Sprawdź obsługę dodatnich ręcznych celów i ograniczenia legalnych przydziałów.'],
 ['targetCards','Karty na ręczne cele','count','Sprawdź pokrycie ręcznych celów bez naruszania pozostałych ograniczeń.']
];
function measure(r,key,side){
 const p=r.comparison?.[side];
 if(!p)return null;
 if(key==='targets'||key==='targetCards'){
  const d=r.details?.previewComparison, a=d?.v1?.targets,b=d?.v4?.targets;
  if(!a||!b||a.players===0||a.players!==b.players||a.cards!==b.cards||a.zeroLimits!==b.zeroLimits)return null;
  return d[side].targets[key==='targets'?'fulfilled':'allocated'];
 }
 if(key==='topShare')return p.sends>0?p.maxReceived/p.sends:null;
 return p[key]??null;
}
function metric(rows,descriptor,get=measure,isolated=false){
 const [key,label,unit,direction]=descriptor;
 const samples=rows.map(r=>({r,a:get(r,key,'v1'),b:get(r,key,'v4')})).filter(x=>Number.isFinite(x.a)&&Number.isFinite(x.b));
 const count=samples.length, divisor=unit==='share'?count:1;
 const a=count?total(samples,x=>x.a)/divisor:null,b=count?total(samples,x=>x.b)/divisor:null;
 const wins4=samples.filter(x=>x.b>x.a).length,wins1=samples.filter(x=>x.a>x.b).length,ties=count-wins1-wins4;
 // "Repeated" means >=3 different rounds in one direction, none in the other.
 // This is a conservative descriptive rule, not statistical significance.
 const status=!count?'missing':isolated||count<3?'observation':wins1&&wins4?'mixed':
  wins1>=3?'investigate':wins4>=3?'positive':wins1||wins4?'observation':'equal';
 // Only same-round comparisons can substantiate a compromise.
 const opposing=descriptors.filter(d=>d[0]!==key&&d[0]!=='targets'&&d[0]!=='targetCards').map(d=>{
  const n=samples.filter(x=>{
   const aa=measure(x.r,d[0],'v1'),bb=measure(x.r,d[0],'v4');
   return aa!==null&&bb!==null&&((x.b>x.a&&bb<aa)||(x.b<x.a&&bb>aa));
  }).length;
  return {label:d[1],count:n};
 }).filter(x=>x.count>0);
 return {key,label,unit,direction,count,a,b,delta:count?b-a:null,wins1,wins4,ties,status,opposing};
}
function pairContext(r){
 const scope=r.details?.plan?.scope;
 const lastRound=r.kind==='event'?scope?.eventLastRound??null:null;
 const activeDecks=r.kind==='event'?scope?.activeEventDecks??null:null;
 const complete=!!(r.strategy&&r.seasonId&&r.buildId&&r.serverSha&&
  (r.kind!=='event'||(r.eventEpoch&&lastRound!==null&&activeDecks!==null)));
 // A missing provenance field cannot turn unrelated rounds into a trend.
 const key=complete?JSON.stringify([r.kind,r.strategy,r.seasonId,r.eventEpoch,r.buildId,r.serverSha,lastRound,activeDecks]):'single:'+r.roundId;
 return {key,complete,strategy:r.strategy,seasonId:r.seasonId,eventEpoch:r.eventEpoch,buildId:r.buildId,serverSha:r.serverSha,lastRound,activeDecks};
}
function eventPriorities(rows){
 const sample=rows.filter(r=>Array.isArray(r.details?.previewComparison?.v1?.tiers)&&Array.isArray(r.details?.previewComparison?.v4?.tiers));
 const levels=[...new Set(sample.flatMap(r=>['v1','v4'].flatMap(s=>r.details.previewComparison[s].tiers.map(t=>t.priority))))].sort((a,b)=>b-a);
 return {covered:sample.length,metrics:levels.map(priority=>{
  const a=total(sample,r=>r.details.previewComparison.v1.tiers.find(t=>t.priority===priority)?.count??0);
  const b=total(sample,r=>r.details.previewComparison.v4.tiers.find(t=>t.priority===priority)?.count??0);
  return {priority,a,b};
 })};
}
function groupComparisons(records,kind){
 const groups=new Map();
 for(const r of records.filter(r=>r.comparison)){
  const context=pairContext(r);
  if(!groups.has(context.key))groups.set(context.key,{context,rows:[]});
  groups.get(context.key).rows.push(r);
 }
 return [...groups.values()].map(({context,rows})=>{
  const metrics=descriptors.filter(d=>kind!=='event'||d[0]!=='ammo').map(d=>metric(rows,d,measure,!context.complete));
  const concentration=metric(rows,['topShare','Udział największego odbiorcy','share',''],measure,!context.complete);
  // A share is a description, never an assertion of fairness or unfairness.
  const tiers=kind==='event'?eventPriorities(rows):null;
  const tradeoffs=rows.filter(r=>{
   const deltas=descriptors.map(d=>[measure(r,d[0],'v1'),measure(r,d[0],'v4')]).filter(([a,b])=>a!==null&&b!==null).map(([a,b])=>b-a);
   return deltas.some(d=>d>0)&&deltas.some(d=>d<0);
  }).length;
  // Which side was really published; null when a group mixes both.
  const chosen=new Set(rows.map(r=>r.algorithm==='v1'?'v1':'v4'));
  return {...context,published:chosen.size===1?[...chosen][0]:null,count:rows.length,from:rows[rows.length-1].publishedAt,to:rows[0].publishedAt,metrics,concentration,tiers,tradeoffs};
 });
}
function observedDiagnostics(records){
 const loads=records.filter(r=>r.plan?.sends>0&&r.details?.plan?.loads?.length);
 const donors=records.filter(r=>r.details?.plan?.scope?.allowedDonors!=null&&r.details.plan.scope.allowedDonors>0);
 const targets=records.filter(r=>r.details?.plan?.targets?.players>0);
 const changed=records.filter(r=>r.closedAt!==null&&r.final&&typeof r.details?.final?.signatureChanged==='boolean');
 const logs=records.filter(r=>r.closedAt!==null&&r.final&&r.details?.final?.logged);
 return {
  loads:{covered:loads.length,topShare:loads.length?total(loads,r=>r.details.plan.loads[0]/r.plan.sends)/loads.length:null,
   threePlus:loads.length?total(loads,r=>r.details.plan.loads.filter(n=>n>=3).length):null,
   recipients:loads.length?total(loads,r=>r.details.plan.loads.length):null},
  donors:{covered:donors.length,sends:donors.length?total(donors,r=>r.plan.sends):null,allowed:donors.length?total(donors,r=>r.details.plan.scope.allowedDonors):null},
  targets:{covered:targets.length,players:targets.length?total(targets,r=>r.details.plan.targets.players):null,
   fulfilled:targets.length?total(targets,r=>r.details.plan.targets.fulfilled):null,cards:targets.length?total(targets,r=>r.details.plan.targets.cards):null,
   allocated:targets.length?total(targets,r=>r.details.plan.targets.allocated):null},
  changed:{covered:changed.length,count:changed.length?changed.filter(r=>r.details.final.signatureChanged).length:null},
  logs:{covered:logs.length,replacements:logs.length?total(logs,r=>r.details.final.logged.replacements):null,
   removals:logs.length?total(logs,r=>r.details.final.logged.removals):null,reversals:logs.length?total(logs,r=>r.details.final.logged.reversals):null}
 };
}
// Accept only records from the validated/selected archive path above.
export function analyzeExchangeInsights(records,kind){
 const summary=summarizeExchanges(records.map(core),{kind});
 const groups=groupComparisons(records,kind);
 return {summary,groups,pairs:total(groups,g=>g.count),observed:observedDiagnostics(records)};
}

// Presentation only: use the existing evidence classes; do not score or change generators.
export function buildExchangeAdvice(group){
 const metrics=group?.metrics??[];
 const order=['ammo','circles','decks','targets','receivers','prepared','targetCards','sends'];
 const ranked=metrics.filter(m=>m.count>0).sort((a,b)=>order.indexOf(a.key)-order.indexOf(b.key));
 const issues=ranked.filter(m=>m.status==='investigate');
 const watch=ranked.filter(m=>m.status==='mixed'||(m.status==='observation'&&m.wins1>0));
 const good=ranked.filter(m=>m.status==='positive');
 const focus=[...issues,...watch];
 const visible=focus.slice(0,3);
 const incomplete=!group?.complete||group.count<3||metrics.some(m=>m.status==='missing'||m.status==='observation');
 return {issues,watch,good,visible,incomplete};
}
