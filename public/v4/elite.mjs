// LAB 0.4C: deterministic target-bundle ejection search on same objective as 0.4B.
import {prepare,evaluate} from './evaluator.mjs';
import {model,optimize} from './optimizer.mjs';
export const compare=(a,b)=>{for(let i=0;i<a.length;i++)if(a[i]!==b[i])return Math.sign(a[i]-b[i]);return 0;};
const zero=()=>[0,0,0,0,0,0];
const add=(a,b)=>a.map((x,i)=>x+b[i]);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
export function elite(c,{baseline=[],diamondValue=4001,timeMs=850,maxChecks=25000,passes=3,initialMs=180,seedOnly=false,order="strategic"}={}){
 const start=performance.now(),s=prepare(c),m=model(s,{diamondValue,order});let checks=0,limited=false;
 const stop=()=>{if(checks>=maxChecks||performance.now()-start>=timeMs){limited=true;return true;}return false;};
 const initial=seedOnly?null:optimize(c,{baseline,diamondValue,order,timeMs:Math.min(initialMs,timeMs),maxChecks:90000});
 let best=evaluate(s,baseline).valid?baseline:[];let bs=m.score(best);
 function offer(p){if(!p||!evaluate(s,p).valid)return false;const z=m.score(p);if(compare(z,bs)>0){best=p;bs=z;return true;}return false;}
 if(initial){offer(initial.plan);if(initial.status==='optimal_for_lab_objective')return {...initial,ms:performance.now()-start,searchChecks:0,passesDone:0};}
 const idsOf=p=>new Set(p.map(([,r,k])=>m.byKey.get(JSON.stringify([r,k]))));
 function setsOf(ids){const sets=new Map();for(const id of ids){const p=m.slots[id].p;if(!sets.has(p))sets.set(p,new Set());sets.get(p).add(id);}return sets;}
 function scoreIds(ids){let a=zero();for(const [p,set] of setsOf(ids))a=add(a,m.playerScore(p,set));return a;}
 function assign(ids){checks++;return m.assign(ids);}
 function validCounts(ids){for(const [p,z] of setsOf(ids))if(z.size>s.limit(p))return false;return true;}
 const max=s.donors.size;
 // A forced bundle is never removed during its insertion; existing slots can be ejected.
 // Try the best ranked one-step legal alternatives, then bounded multi-ejection paths.
 function insert(anchor,b){const forced=new Set(b.ids),union=new Set([...anchor,...forced]);if(union.size===anchor.size)return;
  if(forced.size>s.limit(b.p)||forced.size>max||compare(scoreIds(union),bs)<=0)return;
  let frontier=[union];const seen=new Set();
  for(let depth=0;depth<=Math.min(5,forced.size+2)&&frontier.length&&!stop();depth++){
   const next=[];
   for(const ids of frontier){if(stop())break;const z=scoreIds(ids);if(compare(z,bs)<=0)continue;
    if(ids.size<=max&&validCounts(ids)){const p=assign(ids);if(p){offer(p);continue;}}
    const sets=setsOf(ids);const over=[...sets].filter(([p,set])=>set.size>s.limit(p)).map(([p])=>p);
    for(const id of ids){if(forced.has(id)||over.length&&!over.includes(m.slots[id].p))continue;
     const n=new Set(ids);n.delete(id);const key=[...n].sort((a,b)=>a-b).join(',');if(seen.has(key))continue;seen.add(key);
     const p=m.slots[id].p,old=sets.get(p),remain=new Set(old);remain.delete(id);const sc=sub(z,sub(m.playerScore(p,old),m.playerScore(p,remain)));
     if(compare(sc,bs)>0)next.push({ids:n,score:sc,key});
    }
   }
   next.sort((a,b)=>compare(b.score,a.score)||a.key.localeCompare(b.key));frontier=next.slice(0,4).map(x=>x.ids);
  }
 }
 let passesDone=0;
 for(let pass=0;pass<passes&&!stop();pass++){
  const old=bs,anchor=idsOf(best);const bundles=m.bundles.map(b=>({b,z:scoreIds(new Set([...anchor,...b.ids]))})).sort((a,b)=>compare(b.z,a.z));
  for(const {b} of bundles){if(stop())break;insert(idsOf(best),b);}
  passesDone++;if(compare(bs,old)<=0)break;
 }
 return {plan:best,metrics:evaluate(s,best),score:bs,status:limited?'bounded_limit':'heuristic_complete',checks:(initial?.checks??0)+checks,searchChecks:checks,passesDone,ms:performance.now()-start,baselineValid:evaluate(s,baseline).valid,objective:{diamondValue,order}};
}
