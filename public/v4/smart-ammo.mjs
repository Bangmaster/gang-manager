// Ordinary BALANCED only. No history or backend reads here.
// SMART AMMO 1.1: improve the existing legal plan with a bounded, explicit
// AMMO/spread tradeoff. This is a heuristic, not a global optimum.
import {evaluate,reward} from './evaluator.mjs';
import {compareVector,countRows,matchStrategy,slotKey} from './strategy-core.mjs';

const deck=k=>Number(k.split(':')[0]);
const slots=r=>new Set(r.map(([,p,k])=>slotKey(p,k)));
const includes=(set,items)=>[...items].every(k=>set.has(k));
const own=(o,k)=>Object.hasOwn(o,k);
const waiting=(o,p)=>own(o,p)?o[p]:0;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
// Conservative acceptance policy. Small eligible populations must not lose
// a disproportionate share of recipients; reward must justify each loss.
export const SMART_AMMO_POLICY=Object.freeze({ammoPerLostReceiver:2000,maxLostReceivers:2,maxLostShare:0.2});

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
function score(s,m,rows,wait,metric=evaluate(s,rows)){
 const selected=slots(rows),counts=countRows(rows);
 const closed=m.groups.flatMap(g=>g.decks.filter(d=>includes(selected,d.keys)));
 const circles=m.groups.filter(g=>g.missing.length&&includes(selected,g.missing));
 const prepared=m.groups.filter(g=>[5,6].includes(g.missing.length)&&g.missing.length-(counts[g.p]??0)<=4&&!circles.includes(g));
 const tierCounts=m.tiers.map(t=>closed.filter(d=>d.value===t).length);
 const owners=new Set(prepared.map(g=>g.p));
 const ownTiers=m.tiers.map(t=>closed.filter(d=>d.value===t&&owners.has(d.p)).length);
 const fairness=Object.entries(counts).reduce((n,[p,count])=>n+(count?Math.min(waiting(wait,p),10):0),0);
 return {metric,closed,circles,prepared,tierCounts,ownTiers,fairness};
}

export function smartAmmoReport(s,rows,{waitStreak={}}={}){
 const m=model(s),x=score(s,m,rows,checkedWait(s,waitStreak));
 return {prepared:x.prepared.length,closedByReward:m.tiers.map((reward,i)=>({reward,count:x.tierCounts[i]})).filter(x=>x.count),fairness:x.fairness};
}

export function smartAmmoBalance(s,baseline,{caps,targets={},priority=new Map(),waitStreak={},seeds=[],maxTrials=120,extraMs=1000}={}){
 const m=model(s),wait=checkedWait(s,waitStreak),base=score(s,m,baseline,wait),m0=base.metric;
 if(!m0.valid)throw Error('Nieprawidłowy plan bazowy SMART AMMO.');
 const baseCounts=countRows(baseline),circleLocks=new Set(base.circles.flatMap(g=>g.missing));
 const cap=Object.fromEntries(s.players.map(p=>[p,own(targets,p)?caps[p]:Math.min(caps[p],Math.max(2,baseCounts[p]??0))]));
 const maxLoss=Math.min(SMART_AMMO_POLICY.maxLostReceivers,Math.floor(m0.receivers*SMART_AMMO_POLICY.maxLostShare));
 const loss=x=>Math.max(0,m0.receivers-x.metric.receivers),cost=x=>loss(x)*SMART_AMMO_POLICY.ammoPerLostReceiver;
 // A lost recipient must buy real net deck AMMO, not just a collection
 // threshold. The same charge also applies when comparing two improvements.
 const vector=x=>[x.metric.ammo_decks-cost(x),-loss(x),x.metric.circles,x.prepared.length,
  ...x.ownTiers,...x.tierCounts,x.metric.ammo,x.metric.prepared,x.metric.diamonds,x.metric.receivers,
  x.metric.sends,-x.metric.concentration,x.fairness];
 const better=(x,y)=>compareVector(vector(x),vector(y))>0;
 let best=baseline,bestScore=base,trials=0;
 const frontier=new Map([[0,{rows:baseline,x:base}]]);
 const start=performance.now(),available=(n=maxTrials,ms=extraMs)=>trials<Math.min(n,maxTrials)&&performance.now()-start<Math.min(ms,extraMs);
 const withClosures=x=>new Set([...circleLocks,...x.circles.flatMap(g=>g.missing),
  ...x.closed.filter(d=>d.value>0).flatMap(d=>d.keys)]);
 function consider(rows,locks=circleLocks){
  const selected=slots(rows);
  const metric=evaluate(s,rows);
  if(!includes(selected,locks)||!includes(selected,circleLocks)||!metric.valid)return;
  const counts=countRows(rows);
  if(Object.entries(counts).some(([p,n])=>n>(caps[p]??0))||
   Object.keys(targets).some(p=>(counts[p]??0)<(baseCounts[p]??0)))return;
  const x=score(s,m,rows,wait,metric),mm=x.metric;
  // A new third automatic card must be genuinely productive: every one
  // of these three cards participates in a positive-value complete deck,
  // or the whole circle closes. Existing allocations and manual aims
  // remain possible; a new fourth automatic card is for circles only.
  const closedSlots=new Set(x.closed.filter(d=>d.value>0).flatMap(d=>d.keys));
  for(const [p,n] of Object.entries(counts)){
   if(own(targets,p)||n<=(cap[p]??0))continue;
   if(n<=4&&x.circles.some(g=>g.p===p))continue;
   if(n!==3||rows.filter(([,r,k])=>r===p&&closedSlots.has(slotKey(r,k))).length!==3)return;
  }
  if(mm.circles<m0.circles||mm.sends<m0.sends||loss(x)>maxLoss||
   mm.ammo_decks-m0.ammo_decks<cost(x)||mm.ammo-m0.ammo<cost(x))return;
  const bucket=loss(x),prev=frontier.get(bucket);
  if(!prev||better(x,prev.x))frontier.set(bucket,{rows,x});
  if(better(x,bestScore)){best=rows;bestScore=x;}
 }
 function trial(keys,{seed=best,keep=false,spread=true}={}){
  if(!available())return;
  const locks=keep?withClosures(seed===best?bestScore:score(s,m,seed,wait)):new Set(circleLocks);
  for(const k of keys)locks.add(k);
  if(locks.size>20)return;
  const limits={...cap},counts=Object.create(null);
  for(const k of locks){const [p]=JSON.parse(k);counts[p]=(counts[p]??0)+1;}
  for(const [p,n] of Object.entries(counts)){
   if(n>(caps[p]??0))return;
   if(n<=limits[p])continue;
   if(own(targets,p)||n>4)return;
   if(n===4&&!m.groups.some(g=>g.p===p&&includes(locks,g.missing)))return;
   limits[p]=n;
  }
  trials++;
  consider(matchStrategy({edges:s.edges,caps:limits,targets,priorities:priority,locks,prefer:slots(seed),spread}),locks);
 }
 const bundles=m.groups.flatMap(g=>g.decks).filter(d=>d.value>0&&
  d.keys.length<=(own(targets,d.p)?caps[d.p]:Math.min(caps[d.p],Math.max(3,cap[d.p])))&&includes(m.legal,d.keys))
  .sort((a,b)=>b.value-a.value||a.keys.length-b.keys.length||cmp(a.p,b.p)||cmp(a.keys.join('|'),b.keys.join('|')));
 // The production BALANCED seed, untouched V1 and existing economic solver
 // are useful starting points. They do NOT bypass the acceptance guard.
 // Also project their profitable bundles onto the stricter automatic caps.
 for(const seed of seeds){
  if(!available(12)||!evaluate(s,seed).valid)continue;
  consider(seed);
  const x=score(s,m,seed,wait),keys=new Set(circleLocks),counts=countRows(baseline);
  const lockedCounts=Object.create(null);
  for(const k of keys){const [p]=JSON.parse(k);lockedCounts[p]=(lockedCounts[p]??0)+1;}
  for(const b of x.closed.filter(d=>d.value>0).sort((a,b)=>b.value-a.value||a.keys.length-b.keys.length)){
   const additions=b.keys.filter(k=>!keys.has(k));
   const n=(lockedCounts[b.p]??0)+additions.length;
   const limit=own(targets,b.p)?caps[b.p]:Math.min(caps[b.p],Math.max(3,counts[b.p]??0));
   if(n<=limit&&keys.size+additions.length<=20){for(const k of additions)keys.add(k);lockedCounts[b.p]=n;}
  }
  if(keys.size)trial(keys,{seed});
 }
 // Preserve already achieved full circles; explore newly possible circles
 // without trading away the baseline AMMO or the manual allocation.
 for(const g of m.groups.filter(g=>g.missing.length&&g.missing.length<=4&&g.available.length===g.missing.length).sort((a,b)=>a.missing.length-b.missing.length||cmp(a.p,b.p))){
  if(!available(24,extraMs*.30))break;
  if(includes(slots(best),g.missing)||g.missing.length>caps[g.p])continue;
  trial(g.missing,{keep:true});trial(g.missing);
 }
 // Independent trials first, then accumulate across the found tradeoff
 // frontier, and try pairs that can escape a locally attractive choice.
 for(const b of bundles.slice(0,40)){
  if(!available(60,extraMs*.60))break;
  if(!includes(slots(best),b.keys))trial(b.keys);
 }
 for(const b of bundles.slice(0,32)){
  if(!available(82,extraMs*.78))break;
  if(!includes(slots(best),b.keys))trial(b.keys,{keep:true});
  const neutral=frontier.get(0)?.rows;
  if(neutral&&neutral!==best&&!includes(slots(neutral),b.keys)&&available(82,extraMs*.78))trial(b.keys,{seed:neutral,keep:true});
 }
 const top=bundles.slice(0,12);
 for(let i=0;i<top.length&&available(94,extraMs*.85);i++){
  for(let j=i+1;j<top.length&&available(94,extraMs*.85);j++){
   const keys=[...top[i].keys,...top[j].keys];
   if(!includes(slots(best),keys))trial(keys,{spread:false});
  }
 }
 // The direct 5/6→4 preparation is genuinely achieved, not predicted.
 // Keep profitable closure locks first; unrestricted attempts still face
 // the same AMMO and breadth guard.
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
   trial(keys,{keep:true});trial(keys);
   if(bestScore.prepared.includes(g)||!available())break;
  }
 }
 // Prefer underserved recipients on genuine economic ties; neutral if
 // verified history is unavailable. Never fabricate historical credit.
 const order=m.groups.filter(g=>cap[g.p]>0&&g.available.length).sort((a,b)=>waiting(wait,b.p)-waiting(wait,a.p)||cmp(a.p,b.p));
 for(const g of order){
  if(!available())break;
  if(countRows(best)[g.p])continue;
  const choices=g.available.slice().sort((a,b)=>(priority.get(b)??0)-(priority.get(a)??0)||cmp(a,b));
  for(const key of choices.slice(0,3)){
   trial([key],{keep:true});trial([key]);
   if(countRows(best)[g.p]||!available())break;
  }
 }
 const tradeoff={baseAmmo:m0.ammo,baseDeckAmmo:m0.ammo_decks,baseReceivers:m0.receivers,
  ammoGain:bestScore.metric.ammo-m0.ammo,deckAmmoGain:bestScore.metric.ammo_decks-m0.ammo_decks,
  receiversDelta:bestScore.metric.receivers-m0.receivers,receiverLossLimit:maxLoss,
  ammoPerLostReceiver:SMART_AMMO_POLICY.ammoPerLostReceiver,
  variants:[...frontier].sort(([a],[b])=>a-b).map(([lost,{x}])=>({lost,ammo:x.metric.ammo,deckAmmo:x.metric.ammo_decks,receivers:x.metric.receivers}))};
 return {plan:best,trials,report:smartAmmoReport(s,best,{waitStreak:wait}),tradeoff};
}
