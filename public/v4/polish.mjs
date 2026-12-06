// Bounded economic search over whole recipient/card bundles; no oracle input.
import {prepare,evaluate} from './evaluator.mjs';
import {model} from './optimizer.mjs';
import {maxSends} from './matching.mjs';
export function polish(c,initial,{ms=900,maxRestarts=180,seed=1093,minReceivers=0,onBest=()=>{}}={}){
 const start=performance.now(),s=prepare(c),m=model(s,{order:'ammo'}),floor=evaluate(s,initial);
 if(!floor.valid)throw Error('invalid initial plan');
 const max=maxSends(s).flow;let best=initial,metrics=floor,restarts=0,checks=0;
 let state=seed>>>0;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
 const stop=()=>performance.now()-start>=ms;
 const idsOf=p=>new Set(p.map(([,r,k])=>m.byKey.get(JSON.stringify([r,k]))));
 const locked=new Set();for(const id of idsOf(initial)){const p=m.slots[id].p;if(s.missing.get(p).size<=4&&floor.received[p]===s.missing.get(p).size)locked.add(id);}
 const cmp=(a,b)=>a.ammo-b.ammo||a.receivers-b.receivers||b.concentration-a.concentration;
 function offer(p){if(!p)return;const x=evaluate(s,p);if(!x.valid||x.circles<floor.circles||x.priority_circles<floor.priority_circles||x.prepared<floor.prepared||x.diamonds<floor.diamonds||x.sends<floor.sends||x.long_wait<floor.long_wait||x.receivers<minReceivers)return;if(cmp(x,metrics)>0){best=p;metrics=x;onBest({plan:best,metrics});}}
 const per=new Map(s.players.map(p=>[p,[]]));for(const b of m.bundles)per.get(b.p).push(b);
 // Rebuild using reward bundles first. Deterministic pseudo-random weights diversify local optima.
 for(let r=0;r<maxRestarts&&!stop();r++){
  restarts++;const ids=new Set(locked),sets=new Map(s.players.map(p=>[p,new Set()]));
  if(r%4!==0){for(const id of idsOf(best))if(!locked.has(id)&&rand()<(r%4===1?.2:r%4===2?.5:.75))ids.add(id);}
  for(const id of ids)sets.get(m.slots[id].p).add(id);
  let plan=m.assign(ids);if(!plan)continue;
  const power=[0,1,.5,1.5][r%4],noise=r===0?0:.45+(r%3)*.35;
  while(ids.size<max&&!stop()){
   const options=[];
   for(const p of s.players){const old=sets.get(p),base=m.playerScore(p,old);for(const b of per.get(p)){const next=new Set([...old,...b.ids]),n=next.size-old.size;if(!n||next.size>s.limit(p)||ids.size+n>max)continue;const score=m.playerScore(p,next),delta=score[1]-base[1];const v=(delta+Math.max(0,score[5]-base[5])*.00001+0.001)/Math.pow(n,power)*(1+noise*(rand()-.5));options.push({b,v});}}
   options.sort((a,b)=>b.v-a.v);let accepted=false;
   for(const {b} of options){if(stop())break;checks++;const next=new Set([...ids,...b.ids]),p=m.assign(next);if(!p)continue;for(const id of b.ids){ids.add(id);sets.get(b.p).add(id);}plan=p;accepted=true;break;}
   if(!accepted)break;
  }
  offer(plan);
 }
 return {plan:best,metrics,restarts,checks,ms:performance.now()-start,status:stop()?'bounded_limit':'restart_limit',optimal:false};
}
