import {adapt} from './adapter.mjs';
import {evaluate} from './evaluator.mjs';
import {runV4} from './run.mjs';
export function comparePlans(input, legacy, emit, budgetMs=2200){
 const a=adapt(input), baseline=a.fromLegacy(legacy.planoweWymiany), v1=evaluate(a.s,baseline);
 const result=(plan,phase)=>{const v4=evaluate(a.s,plan);if(!v4.valid)throw Error('Niepoprawna rozpiska V4');return {v1,v4,phase,eligible:[...a.s.eligible],rows1:a.toPreview(baseline),rows4:a.toPreview(plan)};};
 const x=runV4(a.c,baseline,{budgetMs,onBest:r=>emit(result(r.plan,r.phase))});
 return {...result(x.plan,'final'),v4Ms:x.ms,optimal:false};
}
if(typeof self!=='undefined')self.onmessage=({data})=>{const {id,input,legacy,budgetMs}=data;try{const result=comparePlans(input,legacy,r=>self.postMessage({id,type:'candidate',result:r}),budgetMs);self.postMessage({id,type:'done',result});}catch(e){self.postMessage({id,type:'error',error:String(e.message||e)});}};
