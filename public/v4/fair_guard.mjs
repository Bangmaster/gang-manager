// Experimental waiting-aware selection. Does not replace LAB 0.6 policy.
import {prepare,evaluate} from './evaluator.mjs';import {model} from './optimizer.mjs';import {elite,compare} from './elite.mjs';import {generatePortfolio,select,POLICIES} from './guard.mjs';
export function waitingCredit(c,metrics){return Object.entries(metrics.received).reduce((sum,[p,n])=>n&&(c.streak?.[p]??0)>=2?sum+(1+Math.min(4,c.streak[p]))*(.5+.5*(c.engagement?.[p]??.5)):sum,0);}
export function selectWaiting(c,baseline,portfolio,policy=POLICIES.hybrid){
 const ordinary=select(c,baseline,portfolio,policy);const s=prepare(c),m=model(s),d=ordinary.diagnostics;
 const pool=[{name:'baseline',plan:baseline},...portfolio].map(x=>({...x,metrics:evaluate(s,x.plan)})).filter(x=>x.metrics.valid&&x.metrics.priority_circles===d.topPriorityCircles);
 const economic=[...pool].sort((a,b)=>b.metrics.ammo-a.metrics.ammo||compare(m.score(b.plan),m.score(a.plan))||a.name.localeCompare(b.name))[0];
 const allowance=x=>Math.max(Math.floor(d.reference*policy.fraction),x.metrics.diamonds>economic.metrics.diamonds?policy.diamondAllowance:0);
 const eligible=pool.filter(x=>x.metrics.ammo>=d.reference-allowance(x));
 if(!eligible.length)return ordinary;
 const best=eligible.sort((a,b)=>waitingCredit(c,b.metrics)-waitingCredit(c,a.metrics)||compare(m.score(b.plan),m.score(a.plan))||b.metrics.ammo-a.metrics.ammo||a.name.localeCompare(b.name))[0];
 return {...best,diagnostics:{...d,allowance:allowance(best),withinBudget:true,exception:null,lossVsV1:Math.max(0,d.v1Ammo-best.metrics.ammo),lossVsReference:d.reference-best.metrics.ammo,waitingCredit:waitingCredit(c,best.metrics)}};
}
export function waitingPortfolio(c,baseline,{ms=500}={}){const base=generatePortfolio(c,baseline,{ms:ms*.75});const initial=select(c,baseline,base.portfolio);const candidate=elite(c,{baseline:initial.plan,order:'waiting',diamondValue:4001,timeMs:ms*.25,initialMs:ms*.1});return [...base.portfolio,{name:'waiting',plan:candidate.plan}];}
