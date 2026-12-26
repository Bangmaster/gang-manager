// Ordinary BALANCED only. No history or backend reads here.
// Improve the existing legal plan, never exchange a protected reward tier for
// preparation or spread. Bounded heuristic; does not prove a global optimum.
import {evaluate,reward} from './evaluator.mjs';
import {compareVector,countRows,matchStrategy,slotKey} from './strategy-core.mjs';

const deck=k=>Number(k.split(':')[0]);
const slots=r=>new Set(r.map(([,p,k])=>slotKey(p,k)));
const includes=(set,items)=>[...items].every(k=>set.has(k));
const own=(o,k)=>Object.hasOwn(o,k);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
// An upgrade may replace a cheaper closure with a more valuable one, but
// never lose a closure at or above any reward threshold (including zero).
const preservesTiers=(next,prev)=>{let n=0,p=0;return next.every((x,i)=>{n+=x;p+=prev[i];return n>=p;});};

function model(s){
 const legal=new Set(s.edges.map(([,p,k])=>slotKey(p,k)));
 const groups=s.players.map(p=>{
  const missing=[...s.missing.get(p)].map(k=>slotKey(p,k));
  const decks=[];
  for(let t=1;t<=15;t++){
   const keys=[...s.missing.get(p)].filter(k=>deck(k)===t).map(k=>slotKey(p,k));
   if(keys.length)decks.push({p,keys,value:reward(s.c,p,t)});
  }
  return {p,missing,decks,available:missing.filter(k=>legal.has(k))};
 });
 const tiers=[...new Set(groups.flatMap(g=>g.decks.map(d=>d.value)))].sort((a,b)=>b-a);
 return {groups,tiers,legal};
}
function checkedWait(s,raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
 return Object.entries(raw).every(([p,n])=>s.players.includes(p)&&Number.isSafeInteger(n)&&n>=0&&n<=50)?raw:{};
}
function score(s,m,rows,wait){
 const selected=slots(rows),counts=countRows(rows);
 const closed=m.groups.flatMap(g=>g.decks.filter(d=>includes(selected,d.keys)));
 const circles=m.groups.filter(g=>g.missing.length&&includes(selected,g.missing));
 const prepared=m.groups.filter(g=>[5,6].includes(g.missing.length)&&g.missing.length-(counts[g.p]??0)<=4&&!circles.includes(g));
 const tierCounts=m.tiers.map(t=>closed.filter(d=>d.value===t).length);
 const owners=new Set(prepared.map(g=>g.p));
 const ownTiers=m.tiers.map(t=>closed.filter(d=>d.value===t&&owners.has(d.p)).length);
 const metric=evaluate(s,rows);
 const fairness=Object.entries(counts).reduce((n,[p,count])=>n+(count?Math.min(wait[p]??0,10):0),0);
 return {metric,closed,circles,prepared,tierCounts,ownTiers,fairness,
  vector:[metric.circles,...tierCounts,prepared.length,...ownTiers,metric.prepared,metric.ammo,metric.diamonds,metric.receivers,metric.sends,-metric.concentration,fairness]};
}

export function smartAmmoReport(s,rows,{waitStreak={}}={}){
 const m=model(s),x=score(s,m,rows,checkedWait(s,waitStreak));
 return {prepared:x.prepared.length,closedByReward:m.tiers.map((reward,i)=>({reward,count:x.tierCounts[i]})).filter(x=>x.count),fairness:x.fairness};
}

export function smartAmmoBalance(s,baseline,{caps,targets={},priority=new Map(),waitStreak={},maxTrials=100,extraMs=1000}={}){
 const m=model(s),wait=checkedWait(s,waitStreak),base=score(s,m,baseline,wait);
 if(!base.metric.valid)throw Error('Nieprawidłowy plan bazowy SMART AMMO.');
 const baseCounts=countRows(baseline),circleLocks=new Set(base.circles.flatMap(g=>g.missing));
 const cap=Object.fromEntries(s.players.map(p=>[p,own(targets,p)?caps[p]:Math.min(caps[p],Math.max(2,baseCounts[p]??0))]));
 let best=baseline,bestScore=base,trials=0;
 const start=performance.now(),available=()=>trials<maxTrials&&performance.now()-start<extraMs;
 const strategicLocks=()=>{const selected=slots(best);return new Set([...circleLocks,...bestScore.circles.flatMap(g=>g.missing),...bestScore.closed.flatMap(d=>d.keys),...bestScore.prepared.flatMap(g=>g.missing.filter(k=>selected.has(k)))]);};
 function consider(rows,locks){
  if(!includes(slots(rows),locks)||!includes(slots(rows),circleLocks))return;
  const counts=countRows(rows),x=score(s,m,rows,wait),m0=base.metric,mm=x.metric;
  if(!mm.valid||Object.keys(targets).some(p=>(counts[p]??0)<(baseCounts[p]??0)))return;
  // Cumulative tier dominance permits a real reward upgrade, never a
  // downgrade or fewer closures in exchange for preparation/spread.
  if(!preservesTiers(x.tierCounts,bestScore.tierCounts)||
   mm.circles<bestScore.metric.circles||mm.ammo_decks<bestScore.metric.ammo_decks||
   mm.ammo<m0.ammo||mm.sends<m0.sends||mm.receivers<m0.receivers||
   mm.priority_circles<m0.priority_circles||mm.prepared<m0.prepared||mm.diamonds<m0.diamonds)return;
  if(compareVector(x.vector,bestScore.vector)>0){best=rows;bestScore=x;}
 }
 function trial(keys,keep=true,override={}){
  if(!available())return;
  const locks=keep?strategicLocks():new Set(circleLocks);
  for(const k of keys)locks.add(k);
  if(locks.size>20)return;
  const limits={...cap,...override},counts=Object.create(null);
  for(const k of locks){const [p]=JSON.parse(k);counts[p]=(counts[p]??0)+1;}
  if(Object.entries(counts).some(([p,n])=>n>(limits[p]??0)))return;
  trials++;
  consider(matchStrategy({edges:s.edges,caps:limits,targets,priorities:priority,locks,prefer:slots(best)}),locks);
 }
 // Complete circles first. Only these can request a new automatic 3rd/4th
 // card; eligible manual requests and baseline allocations remain bounded.
 for(const g of m.groups.filter(g=>g.missing.length&&g.missing.length<=4&&g.available.length===g.missing.length).sort((a,b)=>a.missing.length-b.missing.length||cmp(a.p,b.p))){
  if(!available())break;
  if(includes(slots(best),g.missing)||g.missing.length>caps[g.p])continue;
  const override=own(targets,g.p)?{}:{[g.p]:Math.max(cap[g.p],g.missing.length)};
  for(const keep of [true,false])trial(g.missing,keep,override);
  if(bestScore.circles.includes(g)&&!own(targets,g.p))cap[g.p]=Math.max(cap[g.p],g.missing.length);
 }
 // High rewards, including player-specific circle reward values.
 const bundles=m.groups.flatMap(g=>g.decks).filter(d=>d.keys.length<=cap[d.p]&&includes(m.legal,d.keys))
  .sort((a,b)=>b.value-a.value||a.keys.length-b.keys.length||cmp(a.p,b.p));
 for(const b of bundles.slice(0,20)){
  if(!available())break;
  if(!includes(slots(best),b.keys))for(const keep of [true,false])trial(b.keys,keep);
 }
 // A real preparation is an actual transition from 5/6 total missing to
 // <=4 missing. The existing different 'prepared' metric stays unchanged.
 for(const g of m.groups.filter(g=>[5,6].includes(g.missing.length)&&cap[g.p]>=g.missing.length-4).sort((a,b)=>a.missing.length-b.missing.length||cmp(a.p,b.p))){
  if(!available())break;
  if(bestScore.prepared.includes(g)||bestScore.circles.includes(g))continue;
  const need=g.missing.length-4,out=[];
  for(let i=0;i<g.available.length;i++){
   if(need===1)out.push([g.available[i]]);
   else for(let j=i+1;j<g.available.length;j++)out.push([g.available[i],g.available[j]]);
  }
  const rank=ks=>m.tiers.map(t=>g.decks.filter(d=>d.value===t&&d.keys.every(k=>ks.includes(k))).length);
  out.sort((a,b)=>compareVector(rank(b),rank(a))||cmp(a.join('|'),b.join('|')));
  for(const keys of out.slice(0,5)){
   for(const keep of [true,false])trial(keys,keep);
   if(bestScore.prepared.includes(g)||!available())break;
  }
 }
 // Spread and history only after strategy. Try waiting/unserved recipients.
 // When history is unavailable every player has identical neutral weight.
 const order=m.groups.filter(g=>cap[g.p]>0&&g.available.length).sort((a,b)=>(wait[b.p]??0)-(wait[a.p]??0)||cmp(a.p,b.p));
 for(const g of order){
  if(!available())break;
  if(countRows(best)[g.p])continue;
  const choices=g.available.slice().sort((a,b)=>(priority.get(b)??0)-(priority.get(a)??0)||cmp(a,b));
  for(const key of choices.slice(0,3)){
   for(const keep of [true,false])trial([key],keep);
   if(countRows(best)[g.p]||!available())break;
  }
 }
 return {plan:best,trials,report:smartAmmoReport(s,best,{waitStreak:wait})};
}
