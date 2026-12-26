import {adapt} from './adapter.mjs';
import {evaluate} from './evaluator.mjs';
import {runV4} from './run.mjs';
import {strategicOrdinary} from './strategy-plan.mjs';
import {smartAmmoReport} from './smart-ammo.mjs';
import {targetReport,fulfilled} from './strategy-core.mjs';
export function comparePlans(input, legacy, emit, budgetMs=2200){
 const a=adapt(input), baseline=a.fromLegacy(legacy.planoweWymiany), v1=evaluate(a.s,baseline);
 const result=(plan,phase)=>{const v4=evaluate(a.s,plan);if(!v4.valid)throw Error('Niepoprawna rozpiska V4');return {v1,v4,phase,eligible:[...a.s.eligible],rows1:a.toPreview(baseline),rows4:a.toPreview(plan),...(input.strategy==='balanced'?{smartAmmo:{v1:smartAmmoReport(a.s,baseline,{waitStreak:input.fairWait}),v4:smartAmmoReport(a.s,plan,{waitStreak:input.fairWait})}}:{})};};
 const start=performance.now();
 const x=input.strategy?strategicOrdinary(a.c,baseline,{strategy:input.strategy,targets:input.requestedCounts??{},budgetMs,waitStreak:input.fairWait}):runV4(a.c,baseline,{budgetMs,onBest:r=>emit(result(r.plan,r.phase))});
 return {...result(x.plan,'final'),...(x.tradeoff?{smartAmmoTradeoff:x.tradeoff}:{}),v4Ms:performance.now()-start,optimal:false,...(input.strategy?{strategy:input.strategy,requested:targetReport(input.requestedCounts??{},x.plan),v1Fulfilled:fulfilled(input.requestedCounts??{},baseline),v4Fulfilled:fulfilled(input.requestedCounts??{},x.plan)}:{})};
}
if(typeof self!=='undefined')self.onmessage=({data})=>{const {id,input,legacy,budgetMs}=data;try{const result=comparePlans(input,legacy,r=>self.postMessage({id,type:'candidate',result:r}),budgetMs);self.postMessage({id,type:'done',result});}catch(e){self.postMessage({id,type:'error',error:String(e.message||e)});}};
