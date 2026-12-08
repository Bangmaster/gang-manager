// Preserve existing recipient/card slots when augmenting donor assignment.
// Bounded local search, not proof of global optimum with strategic constraints.
import {evaluate} from './evaluator.mjs';
import {model} from './optimizer.mjs';
import {maxSends} from './matching.mjs';
import {compare} from './elite.mjs';
export function donorGuard(s,plan,{rank,maxChecks=3000,timeMs=150}={}){
 let best=plan.map(e=>[...e]),metrics=evaluate(s,best),checks=0,limited=false;
 if(!metrics.valid||typeof rank!=='function')throw Error('invalid guard input');
 const start=performance.now(),maximum=maxSends(s).flow,before=best.length;
 if(before===maximum)return {plan:best,metrics,maximum,added:0,checks,limited:false};
 const m=model(s,{order:'reward-v2'}),stop=()=>{if(checks>=maxChecks||performance.now()-start>=timeMs){limited=true;return true;}return false;};
 while(best.length<maximum&&!stop()){
  const ids=new Set(best.map(([,p,k])=>m.byKey.get(JSON.stringify([p,k]))));
  const counts=new Map();for(const [,p] of best)counts.set(p,(counts.get(p)??0)+1);
  let candidate=null;
  for(const slot of m.slots){
   if(stop())break;
   if(ids.has(slot.id)||(counts.get(slot.p)??0)>=s.limit(slot.p))continue;
   checks++;
   const p=m.assign(new Set([...ids,slot.id]));if(!p)continue;
   const v=evaluate(s,p);
   if(!v.valid||v.sends!==metrics.sends+1||compare(rank(v).slice(0,5),rank(metrics).slice(0,5))<0)continue;
   if(!candidate||compare(rank(v),rank(candidate.metrics))>0)candidate={plan:p,metrics:v};
  }
  if(!candidate)break;
  best=candidate.plan;metrics=candidate.metrics;
 }
 return {plan:best,metrics,maximum,added:best.length-before,checks,limited};
}
