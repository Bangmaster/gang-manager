import {prepare,evaluate} from './evaluator.mjs';import {generatePortfolio} from './guard.mjs';import {repairWaiting} from './repair_waiting.mjs';import {polish} from './polish.mjs';
export function runV4(c,baseline,{budgetMs=2200,onBest=()=>{}}={}){
 const t=performance.now(),s=prepare(c),v1=evaluate(s,baseline);if(!v1.valid)throw Error('invalid baseline');
 const emit=(plan,phase)=>{const metrics=evaluate(s,plan);if(!metrics.valid)throw Error('invalid result');onBest({plan,metrics,phase});return metrics;};
 let best=baseline,metrics=emit(best,'baseline');
 const remaining=()=>Math.max(0,budgetMs-(performance.now()-t));
 if(remaining()>0){const {portfolio}=generatePortfolio(c,baseline,{ms:Math.min(800,remaining()*.45)});const out=repairWaiting(c,baseline,portfolio,{ms:Math.min(100,remaining())});best=out.plan;metrics=emit(best,'strategic');}
 // Protect receiver count as well as economic and strategic floors.
 const original=metrics;const timings=[];
 for(const seed of [1093,8231,44449,1911]){if(remaining()<5)break;const x=polish(c,best,{ms:Math.min(remaining(),300),maxRestarts:350,seed,minReceivers:original.receivers,onBest:({plan})=>emit(plan,'economic')});timings.push({seed,ms:x.ms,restarts:x.restarts});best=x.plan;metrics=x.metrics;}
 return {plan:best,metrics,ms:performance.now()-t,timings,optimal:false};
}
