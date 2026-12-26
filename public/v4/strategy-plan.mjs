import {prepare,evaluate,reward} from './evaluator.mjs';
import {STRATEGIES,exactTargets,slotKey,chooseStrategy,targetReport,fulfilled} from './strategy-core.mjs';
import {runV4} from './run.mjs';
import {smartAmmoBalance} from './smart-ammo.mjs';
const deck=k=>Number(k.split(':')[0]);
export function strategicOrdinary(c,baseline,{strategy,targets={},budgetMs=2200,waitStreak={}}={}){
 if(!STRATEGIES.includes(strategy))throw Error('Nieprawidłowa strategia.');
 const s=prepare(c),requested=exactTargets(targets,s.players),caps=Object.fromEntries(s.players.map(p=>[p,Math.min(s.limit(p),requested[p]??20)]));
 const original=runV4(c,baseline,{budgetMs:strategy==='balanced'?budgetMs*.55:budgetMs});
 if(strategy==='max-profit'&&!Object.keys(requested).length)return {...original,requested:[]};
 const legal=new Set(s.edges.map(([,p,k])=>slotKey(p,k))),bundles=[],priority=new Map();
 for(const p of s.players){
  const missing=[...s.missing.get(p)],add=(cards,value,circle=false)=>{
   const keys=cards.map(k=>slotKey(p,k));if(keys.length>0&&keys.every(k=>legal.has(k)))bundles.push({p,keys,value,circle});
  };
  if(missing.length<=4)add(missing,0,true);
  for(let t=1;t<=15;t++){const cards=missing.filter(k=>deck(k)===t),value=reward(c,p,t);
   add(cards,value);for(const k of cards)priority.set(slotKey(p,k),Math.min(99,Math.round(70/Math.max(1,cards.length)+Math.log1p(value)*2)));
  }
 }
 bundles.sort((a,b)=>Number(b.circle)-Number(a.circle)||b.value/Math.max(1,b.keys.length)-a.value/Math.max(1,a.keys.length)||a.p.localeCompare(b.p));
 let baseEconomic=[];
 if(strategy==='balanced'){
  const limits=Object.fromEntries(s.players.map(p=>[p,Object.hasOwn(requested,p)?caps[p]:Math.min(2,caps[p])]));
  const c2={...c,limits},counts=Object.create(null),seed=baseline.filter(([,p])=>{if((counts[p]??0)>=limits[p])return false;counts[p]=(counts[p]??0)+1;return true;});
  baseEconomic=[runV4(c2,seed,{budgetMs:budgetMs*.40}).plan];
 }
 const metrics=r=>evaluate(s,r);
 const rank=r=>{const m=metrics(r);return [m.priority_circles,m.ammo,m.prepared,m.diamonds,m.sends,m.receivers,-m.concentration];};
 const chosen=chooseStrategy({strategy,edges:s.edges,caps,targets:requested,priority,bundles,economic:[original.plan,baseline],baseEconomic,rank,valid:r=>metrics(r).valid});
 const improved=strategy==='balanced'?smartAmmoBalance(s,chosen,{caps,targets:requested,priority,waitStreak,seeds:[original.plan,baseline]}):null;
 const plan=improved?.plan??chosen;
 return {plan,metrics:metrics(plan),requested:targetReport(requested,plan),fulfilled:fulfilled(requested,plan),optimal:false,...(improved?{tradeoff:improved.tradeoff}:{})};
}
