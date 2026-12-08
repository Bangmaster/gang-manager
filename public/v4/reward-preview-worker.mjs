// Isolated preview only. No Firebase, API or storage.
import {compareRewardV2} from './rewardEngineV2.mjs';
import {adapt} from './adapter.mjs';
import {evaluate} from './evaluator.mjs';
import {REWARD_V2} from './rewardProfile.mjs';
import {explainDecision} from './decisionExplainer.mjs';
export function comparePreview(input,legacy,oldV4,budgetMs=2200){
 const a=adapt({...input,rewardModel:REWARD_V2});
 const v1=evaluate(a.s,a.fromLegacy(legacy)),old=evaluate(a.s,a.fromLegacy(oldV4));
 const next=compareRewardV2(input,legacy,{oldV4Rows:oldV4,budgetMs});
 if(!next.metrics.valid||[v1,old].some(x=>next.metrics.circles<x.circles||(next.metrics.circles===x.circles&&next.metrics.ammo<x.ammo)))throw Error('Naruszenie hierarchii nagród');
 let explanation=null,explanationError=null;
 try{explanation=explainDecision(input,a,{v1:a.fromLegacy(legacy),old:a.fromLegacy(oldV4),next:next.plan});}catch(e){explanationError=String(e.message||e);}
 return {explanation,explanationError,v1,old,next:next.metrics,rows1:legacy,rowsOld:oldV4,rowsNext:next.rows,source:next.name,ms:next.ms,donorUtilization:next.donorUtilization};
}
if(typeof self!=='undefined')self.onmessage=({data})=>{try{const result=comparePreview(data.input,data.legacy,data.oldV4,data.budgetMs);self.postMessage({id:data.id,ok:true,result});}catch(e){self.postMessage({id:data.id,ok:false,error:String(e.message||e)});}};
