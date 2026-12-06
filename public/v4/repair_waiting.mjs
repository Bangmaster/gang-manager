// Experimental targeted repair after AMMO GUARD, same top-circle class, budget and strategic floors.
import {prepare,evaluate} from './evaluator.mjs';import {model} from './optimizer.mjs';import {compare} from './elite.mjs';import {select,POLICIES} from './guard.mjs';import {waitingCredit} from './fair_guard.mjs';
export function repairWaiting(c,baseline,portfolio,{ms=200,maxChecks=3000,policy=POLICIES.hybrid}={}){
 const s=prepare(c),m=model(s),initial=select(c,baseline,portfolio,policy),start=performance.now();let best=initial,credit=waitingCredit(c,best.metrics),checks=0;
 const pool=[{name:'baseline',plan:baseline},...portfolio].map(x=>({...x,metrics:evaluate(s,x.plan)})).filter(x=>x.metrics.valid&&x.metrics.priority_circles===initial.diagnostics.topPriorityCircles);
 const economic=[...pool].sort((a,b)=>b.metrics.ammo-a.metrics.ammo||compare(m.score(b.plan),m.score(a.plan))||a.name.localeCompare(b.name))[0];const reference=initial.diagnostics.reference;
 const allowance=x=>Math.max(Math.floor(reference*policy.fraction),x.diamonds>economic.metrics.diamonds?policy.diamondAllowance:0);
 const allowed=x=>x.priority_circles===initial.metrics.priority_circles&&x.diamonds>=initial.metrics.diamonds&&x.prepared>=initial.metrics.prepared&&x.ammo>=(initial.diagnostics.withinBudget?reference-allowance(x):initial.metrics.ammo);
 const stop=()=>checks>=maxChecks||performance.now()-start>=ms;
 for(let pass=0;pass<4&&!stop();pass++){
  const anchor=best,anchorCredit=credit,ids=new Set(anchor.plan.map(([,p,k])=>m.byKey.get(JSON.stringify([p,k]))));
  const targets=m.slots.map((x,i)=>({x,i})).filter(({x,i})=>!ids.has(i)&&!anchor.metrics.received[x.p]&&(c.streak?.[x.p]??0)>=2).sort((a,b)=>(c.streak[b.x.p]??0)-(c.streak[a.x.p]??0)||(c.engagement?.[b.x.p]??.5)-(c.engagement?.[a.x.p]??.5)||a.i-b.i);
  for(const {i,x} of targets){if(stop())break;for(const rem of [null,...ids]){if(stop())break;checks++;const next=new Set(ids);if(rem!==null)next.delete(rem);next.add(i);if(next.size>s.donors.size||s.limit(x.p)<1)continue;const plan=m.assign(next);if(!plan)continue;const metrics=evaluate(s,plan);if(!metrics.valid||!allowed(metrics))continue;const val=waitingCredit(c,metrics);if(val<credit||val===credit&&compare(m.score(plan),m.score(best.plan))<=0)continue;best={name:'targeted_waiting_repair',plan,metrics};credit=val;}}
  if(credit<=anchorCredit)break;
 }
 if(best===initial)return {...initial,repair:{checks,improved:false,credit,ms:performance.now()-start}};
 const a=allowance(best.metrics),withinBudget=best.metrics.ammo>=reference-a;return {...best,diagnostics:{...initial.diagnostics,allowance:a,withinBudget,exception:withinBudget?null:initial.diagnostics.exception,lossVsV1:Math.max(0,initial.diagnostics.v1Ammo-best.metrics.ammo),lossVsReference:reference-best.metrics.ammo},repair:{checks,improved:credit>waitingCredit(c,initial.metrics),credit,ms:performance.now()-start}};
}
