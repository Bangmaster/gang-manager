// DATA CORE 1.1: anonymous aggregates only. No generator, persistence or network.
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const int=(v,max=20)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const id=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=200;
const sum=a=>a.reduce((n,v)=>n+v,0);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sorted=a=>a.slice().sort((x,y)=>y-x);
export function recipientCounts(signature){
 const counts=new Map();for(const [,p] of JSON.parse(signature))counts.set(p,(counts.get(p)??0)+1);return counts;
}
export function observedLoads(signature){return sorted([...recipientCounts(signature).values()]);}
export function normalizeLoads(value,plan){
 if(!Array.isArray(value)||!plan||value.length>20||value.some(n=>!int(n)||n===0)||sum(value)!==plan.sends)return null;
 const loads=sorted(value);
 if(plan.receivers!==undefined&&loads.length!==plan.receivers)return null;
 if(plan.maxReceived!==undefined&&(loads[0]??0)!==plan.maxReceived)return null;
 return loads;
}
const allowedList=v=>Array.isArray(v)&&v.length<=20&&v.every(id)&&new Set(v).size===v.length?v:null;
export function allowedScope(policy,eventV4){
 const donors=allowedList(policy?.donorIds),receivers=allowedList(policy?.receiverIds);
 return {allowedDonors:donors?.length??null,allowedReceivers:receivers?.length??null,activeEventDecks:eventV4?(allowedList(policy?.activeDeckIds)?.length??null):null,eventLastRound:eventV4&&typeof policy?.lastRound==='boolean'?policy.lastRound:null};
}
// Zero targets are exclusions, not successful positive requests. No IDs leave this helper.
export function targetTotals(requests,counts,allowed){
 if(!obj(requests)||!(counts instanceof Map))return null;
 const entries=Object.entries(requests);if(entries.length>20||entries.some(([p,n])=>!id(p)||!int(n)||(n>0&&allowed&&!allowed.includes(p))))return null;
 const positive=entries.filter(([,n])=>n>0);
 const received=positive.map(([p,n])=>Math.min(n,counts.get(p)??0));
 if(received.some(n=>!int(n)))return null;
 return {players:positive.length,cards:sum(positive.map(([,n])=>n)),fulfilled:positive.filter(([p,n])=>(counts.get(p)??0)>=n).length,allocated:sum(received),zeroLimits:entries.length-positive.length};
}
export function observedTargets(policy,signature,eventV4,members){
 try{
  const allowed=allowedList(policy?.receiverIds);if(!allowed)return null;
  const counts=recipientCounts(signature);
  if(eventV4)return targetTotals(policy.requestedCounts,counts,allowed);
  if(!Array.isArray(members)||members.length>20)return null;
  const names=new Map(),ids=new Set();
  for(const p of members){const key=String(p?.id??'');if(!id(key)||!id(p?.nazwa)||ids.has(key)||names.has(p.nazwa))return null;ids.add(key);names.set(p.nazwa,key);}
  if([...counts.keys()].some(n=>!names.has(n))||allowed.some(p=>!ids.has(p))||Object.keys(policy.requestedCounts??{}).some(p=>!ids.has(p)))return null;
  return targetTotals(policy.requestedCounts,new Map([...counts].map(([n,k])=>[names.get(n),k])),allowed);
 }catch{return null;}
}
function normalizeTargets(t,plan){
 if(!obj(t)||!plan||!['players','cards','fulfilled','allocated','zeroLimits'].every(k=>int(t[k],k==='cards'?400:20)))return null;
 const {players,cards,fulfilled,allocated,zeroLimits}=t;
 if(players+zeroLimits>20||cards<players||cards>players*20||fulfilled>players||allocated<fulfilled||allocated>cards||allocated>plan.sends||allocated>cards-(players-fulfilled)||(fulfilled===players)!==(allocated===cards))return null;
 return {players,cards,fulfilled,allocated,zeroLimits};
}
function normalizeTiers(tiers,plan,kind){
 if(kind!=='event'||!plan||plan.decks===null||!Array.isArray(tiers)||tiers.length>140)return null;
 const seen=new Set(),out=[];
 for(const row of tiers){if(!obj(row)||!int(row.priority,1000000)||!int(row.count)||seen.has(row.priority))return null;seen.add(row.priority);out.push({priority:row.priority,count:row.count});}
 if(sum(out.map(r=>r.count))!==plan.decks)return null;
 return out.sort((a,b)=>b.priority-a.priority);
}
export function normalizePreviewDetail(value,plan,kind){
 if(!obj(value))return null;const loads=normalizeLoads(value.loads,plan);if(loads===null)return null;
 return {loads,targets:normalizeTargets(value.targets,plan),tiers:normalizeTiers(value.tiers,plan,kind)};
}
// Preview-only data. Failure must never stop publishing or invoke an engine.
export function previewDetail(report,plan,kind,requests){
 try{
  if(!report||!Array.isArray(report.players)||report.players.length>20)return null;
  const counts=new Map();
  for(const p of report.players){const key=String(p?.id??'');if(!id(key)||counts.has(key)||!Array.isArray(p.cards)||p.cards.length===0||p.cards.length>20)return null;counts.set(key,p.cards.length);}
  return normalizePreviewDetail({loads:[...counts.values()],targets:targetTotals(requests,counts),tiers:report.score?.closedByPriority??null},plan,kind);
 }catch{return null;}
}
export function capturePlanDetail({signature,policy,eventV4,members,plan,preview,kind}){
 const loads=observedLoads(signature),scope=allowedScope(policy,eventV4),targets=observedTargets(policy,signature,eventV4,members);
 const selected=normalizePreviewDetail(preview,plan,kind);
 return normalizedPlanDetail({loads,scope,targets,previewTiers:selected&&same(selected.loads,loads)?selected.tiers:null},plan,kind);
}
export function captureComparisonDetail(value,pair,kind,algorithm,selectedPlan){
 if(!pair||!selectedPlan||!obj(value))return null;
 const v1=normalizePreviewDetail(value.v1,pair.v1,kind),v4=normalizePreviewDetail(value.v4,pair.v4,kind);
 const selected=algorithm==='v1'?v1:v4;
 if(!v1||!v4||!same(selected.loads,selectedPlan.loads)||!same(selected.tiers,selectedPlan.previewTiers))return null;
 if(selectedPlan.targets!==null&&(!same(selected.targets,selectedPlan.targets)||!same(v1.targets&&[v1.targets.players,v1.targets.cards,v1.targets.zeroLimits],v4.targets&&[v4.targets.players,v4.targets.cards,v4.targets.zeroLimits])))return null;
 // A request comparison without an independently observed selected target stays unknown.
 return {v1:{...v1,targets:selectedPlan.targets===null?null:v1.targets},v4:{...v4,targets:selectedPlan.targets===null?null:v4.targets}};
}
const AUDIT={'potwierdzenie':'confirmations','cofniecie':'reversals','podmiana':'replacements','usuniecie_pozycji':'removals'};
function auditCounts(logs){
 if(!Array.isArray(logs)||logs.length>1000)return null;
 const out={confirmations:0,reversals:0,replacements:0,removals:0};let publications=0;
 for(const e of logs){if(e?.typ==='publikacja'){publications++;continue;}if(!Object.hasOwn(AUDIT,e?.typ))return null;out[AUDIT[e.typ]]++;}
 return publications===1?out:null;
}
export function observedFinalDetail(signature,history,signatureChanged){
 return {loads:observedLoads(signature),logged: auditCounts(history.logiPotwierdzen),signatureChanged};
}
function normalizedPlanDetail(value,plan,kind){
 if(!obj(value))return null;const loads=normalizeLoads(value.loads,plan);if(loads===null)return null;
 const countOrNull=(v,min)=>int(v)&&v>=min?v:null;
 return {loads,scope:{allowedDonors:countOrNull(value.scope?.allowedDonors,plan.sends),allowedReceivers:countOrNull(value.scope?.allowedReceivers,plan.receivers),activeEventDecks:kind==='event'&&int(value.scope?.activeEventDecks,7)?value.scope.activeEventDecks:null,eventLastRound:kind==='event'&&typeof value.scope?.eventLastRound==='boolean'?value.scope.eventLastRound:null},targets:normalizeTargets(value.targets,plan),previewTiers:normalizeTiers(value.previewTiers,plan,kind)};
}
function normalizedFinalDetail(value,final){
 if(!obj(value))return null;const loads=normalizeLoads(value.loads,final);if(loads===null)return null;
 const keys=Object.values(AUDIT),logged=obj(value.logged)&&keys.every(k=>int(value.logged[k],1000))&&sum(keys.map(k=>value.logged[k]))<=999?Object.fromEntries(keys.map(k=>[k,value.logged[k]])):null;
 return {loads,logged,signatureChanged:typeof value.signatureChanged==='boolean'?value.signatureChanged:null};
}
// Rebuild the public whitelist, not an arbitrary nested object from the DB.
export function normalizeArchiveDetails(value,base,comparison,algorithm){
 if(!obj(value))return null;
 const plan=normalizedPlanDetail(value.plan,base.plan,base.kind);
 return {plan,previewComparison:captureComparisonDetail(value.previewComparison,comparison,base.kind,algorithm,plan),final:normalizedFinalDetail(value.final,base.final)};
}
