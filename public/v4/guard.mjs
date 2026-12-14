// LAB ONLY. Candidate portfolio and explicit economic guard. No external writes.
import {prepare,evaluate} from './evaluator.mjs';
import {elite,compare} from './elite.mjs';
import {model} from './optimizer.mjs';
export const POLICIES={strict:{fraction:0,diamondAllowance:0},p5:{fraction:.05,diamondAllowance:0},p10:{fraction:.10,diamondAllowance:0},hybrid:{fraction:.05,diamondAllowance:4000}};
export function select(c,baseline,portfolio,policy=POLICIES.hybrid){
 if(!Number.isFinite(policy.fraction)||policy.fraction<0||policy.fraction>1||!Number.isFinite(policy.diamondAllowance)||policy.diamondAllowance<0)throw Error('invalid policy');
 const s=prepare(c),m=model(s),v1=evaluate(s,baseline);if(!v1.valid)throw Error('invalid baseline');
 const candidates=[{name:'V1',plan:baseline},...portfolio].map(({name,plan})=>({name,plan,metrics:evaluate(s,plan)})).filter(x=>x.metrics.valid).map(x=>({...x,score:m.score(x.plan)}));
 // Protect the most achievable priority circles among *found* plans; not a proof of optimum.
 const top=Math.max(...candidates.map(x=>x.metrics.priority_circles));
 const pool=candidates.filter(x=>x.metrics.priority_circles===top);
 const byAmmo=(a,b)=>b.metrics.ammo-a.metrics.ammo||compare(b.score,a.score)||a.name.localeCompare(b.name);
 const economic=[...pool].sort(byAmmo)[0];
 const reference=Math.max(v1.ammo,economic.metrics.ammo);
 const allowance=x=>Math.max(Math.floor(reference*policy.fraction),x.metrics.diamonds>economic.metrics.diamonds?policy.diamondAllowance:0);
 const qualified=pool.filter(x=>x.metrics.ammo>=reference-allowance(x));
 const best=qualified.sort((a,b)=>compare(b.score,a.score)||byAmmo(a,b))[0]??economic;
 return {...best,diagnostics:{reference,v1Ammo:v1.ammo,economicAmmo:economic.metrics.ammo,topPriorityCircles:top,allowance:allowance(best),withinBudget:best.metrics.ammo>=reference-allowance(best),exception:qualified.length===0?'circle_priority_or_insufficient_search':null,lossVsV1:Math.max(0,v1.ammo-best.metrics.ammo),lossVsReference:reference-best.metrics.ammo,policy}};
}
export function generatePortfolio(c,baseline,{fairBaseline,ms=1200}={}){
 const s=prepare(c),m=model(s),a=[];const add=(name,plan)=>{if(evaluate(s,plan).valid)a.push({name,plan});};
 if(fairBaseline)add('V1 fair',fairBaseline);
 const seeds=[baseline,...a.map(x=>x.plan)].filter(p=>evaluate(s,p).valid);if(!seeds.length)throw Error('invalid seeds');
 const seed=[...seeds].sort((a,b)=>compare(m.score(b),m.score(a)))[0];
 const runs=[['strategic',4001,.37],['strategic-low',1500,.18],['ammo',0,.28],['balanced',4001,.17]];
 const timings=[];let prior=seed;
 for(const [name,diamondValue,share] of runs){const order=name==='strategic-low'?'strategic':name;const mm=model(s,{diamondValue,order});const start=[baseline,prior,...a.map(x=>x.plan)].filter(p=>evaluate(s,p).valid).sort((a,b)=>compare(mm.score(b),mm.score(a)))[0];const out=elite(c,{baseline:start,diamondValue,order,timeMs:ms*share,initialMs:ms*share*.4});add(name,out.plan);prior=out.plan;timings.push({name,ms:out.ms,status:out.status});}
 return {portfolio:a,timings};
}
