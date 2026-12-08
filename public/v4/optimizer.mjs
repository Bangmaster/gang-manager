// LAB ONLY. Deterministic bundle search, exact enumeration for small problems.
import {prepare,evaluate,cardType,reward,thresholds} from './evaluator.mjs';
import {maxSends} from './matching.mjs';
import {isRewardV2,crosses} from './rewardProfile.mjs';
const deck=k=>+k.split(':')[0];
const cmp=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]!==b[i])return a[i]>b[i]?1:-1;}return 0;};
const zero=order=>Array(order==='reward-v2'?10:order==='reward-v2-before-donor'?9:6).fill(0);
const plus=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export function model(s,{diamondValue=4001,order="strategic"}={}){
 const {c,players,missing}=s;
 const v2=order==='reward-v2'||order==='reward-v2-before-donor';if(v2!==isRewardV2(c.rewardModel))throw Error('reward model/order mismatch');
 const diamond=k=>cardType(c,k)==='D', slots=[], byKey=new Map(), byP=new Map(players.map(p=>[p,[]])), donorsByCard=new Map(), demandByCard=new Map();
 for(const [d,p,k] of s.edges){const key=JSON.stringify([p,k]);let id=byKey.get(key);if(id===undefined){id=slots.length;byKey.set(key,id);slots.push({id,p,k,ds:[]});byP.get(p).push(id);}slots[id].ds.push(d);
 if(!donorsByCard.has(k)){donorsByCard.set(k,new Set());demandByCard.set(k,new Set());}donorsByCard.get(k).add(d);demandByCard.get(k).add(p);}
 const data=new Map(), bundles=[];
 for(const p of players){const b=[...missing.get(p)],ids=byP.get(p),map=new Map(ids.map(i=>[slots[i].k,i])), groups=[], seen=new Set();
 const group=(ks,kind)=>{if(!ks.length||ks.some(k=>!map.has(k)))return null;const is=ks.map(k=>map.get(k)).sort((a,b)=>a-b);const key=is.join(',');if(!seen.has(key)){seen.add(key);bundles.push({p,ids:is,kind});}return is;};
 const cur=b.filter(k=>diamond(k)===(c.kind==='D')),dia=b.filter(diamond);
 const circle=v2||b.length<=4?group(b,'circle'):null;
 const prep=b.length<=4&&b.length>cur.length?group(cur,'prepare'):null;
 const di=group(dia,'diamond');
 const prepDecks=[];
 for(let t=1;t<=15;t++){const cards=b.filter(k=>deck(k)===t),a=group(cards,'deck');if(a)groups.push([a,reward(c,p,t)]);if(v2){const current=cards.filter(k=>cardType(c,k)===c.kind);if(current.length<cards.length){const g=group(current,'prepare-deck');if(g)prepDecks.push(g);}}}
 if(v2){const need=80-(135-b.length);if(need>0&&need<=ids.length&&need<=s.limit(p)){const choices=[...ids].sort((a,b)=>slots[b].ds.length-slots[a].ds.length||a-b);for(const ks of [choices.slice(0,need),choices.slice(-need)])group(ks.map(i=>slots[i].k),'milestone80');}}
 for(const id of ids)group([slots[id].k],'single');
 const streak=c.streak?.[p]??0,eng=c.engagement?.[p]??.5, soft=[0];for(let n=1;n<=ids.length;n++)soft.push(soft[n-1]+Math.round(10000*(4+4*eng+Math.min(4,streak)*eng)/n));
 data.set(p,{b:b.length,circle,prep,di,groups,prepDecks,streak,eng,soft});}
 const rarity=slots.map(({k})=>Math.round(10000*(Math.min(1,demandByCard.get(k).size/Math.max(1,donorsByCard.get(k).size)/5)+.1)));
 function playerScore(p,set){const x=data.get(p),n=set.size;if(!n)return zero(order);const has=a=>a&&a.every(i=>set.has(i));let ammo=0,bonus=0;
 for(const [g,r] of x.groups)if(has(g))ammo+=r;
 for(const [k,v] of Object.entries(thresholds(c)))if(135-x.b<+k&&+k<=135-x.b+n){ammo+=v;bonus+=k==='80'?80000:k==='60'?40000:0;}
 if(v2)return [Number(x.b>0&&n===x.b),ammo,Number(crosses(135-x.b,135-x.b+n,80)),x.groups.filter(([g])=>has(g)).length,x.prepDecks.filter(has).length,...(order==='reward-v2'?[n]:[]),Number(x.streak>=3),1,-n*(n-1)/2,Math.round(10000*x.eng)];
 const circle=Number(!!has(x.circle)),prep=Number(!!has(x.prep)),di=Number(!!has(x.di)),wait=x.streak>=2?Math.round(10000*(1+Math.min(4,x.streak)*(.5+.5*x.eng))):0,soft=x.soft[n]+bonus+[...set].reduce((a,i)=>a+rarity[i],0);
 if(order==="ammo")return [circle,ammo,prep,di,wait,soft];
 if(order==="waiting")return [circle,wait,ammo+diamondValue*di,prep,soft,n];
 if(order==="balanced")return [circle,ammo+diamondValue*di,prep,wait,soft,n];
 return [circle,prep,wait,ammo+diamondValue*di,soft,n];}
 function score(plan){const sets=new Map();for(const [,p,k] of plan){if(!sets.has(p))sets.set(p,new Set());sets.get(p).add(byKey.get(JSON.stringify([p,k])));}return [...sets].reduce((a,[p,z])=>plus(a,playerScore(p,z)),zero(order));}
 // Exact assignment of selected recipient/card slots, using augmenting paths.
 function assign(ids){const owner=new Map(),matched=new Map();function aug(i,seen){for(const d of slots[i].ds){if(seen.has(d))continue;seen.add(d);const j=owner.get(d);if(j===undefined||aug(j,seen)){owner.set(d,i);matched.set(i,d);return true;}}return false;}
 for(const i of [...ids].sort((a,b)=>slots[a].ds.length-slots[b].ds.length||a-b))if(!aug(i,new Set()))return null;
 return [...ids].sort((a,b)=>a-b).map(i=>[matched.get(i),slots[i].p,slots[i].k]);}
 return {slots,byKey,byP,bundles,playerScore,score,assign};
}
export function optimize(c,{timeMs=1000,maxChecks=120000,exactLimit=30000,baseline=[],diamondValue=4001,order="strategic",wide=false}={}){
 const start=performance.now(),s=prepare(c),m=model(s,{diamondValue,order}),groups=new Map();for(const e of s.edges){if(!groups.has(e[0]))groups.set(e[0],[]);groups.get(e[0]).push(e);}const donors=[...groups.keys()].sort();let combos=1;for(const d of donors)combos*=1+groups.get(d).length;
 let best=[],bs=zero(order),checks=0,stopped=false,exact=false;const outOfTime=()=>{if(checks>=maxChecks||performance.now()-start>=timeMs){stopped=true;return true;}return false;};
 function offer(p){if(!evaluate(s,p).valid)throw Error('invalid candidate');const z=m.score(p);if(cmp(z,bs)>0){best=p.map(e=>[...e]);bs=z;return true;}return false;}
 if(evaluate(s,baseline).valid)offer(baseline);
 if(combos<=exactLimit){const used=new Set(),counts=new Map(),plan=[];function dfs(i){if(outOfTime())return;if(i===donors.length){checks++;offer(plan);return;}dfs(i+1);for(const e of groups.get(donors[i])){if(stopped)return;const [,p,k]=e,key=JSON.stringify([p,k]),n=counts.get(p)??0;if(used.has(key)||n>=s.limit(p))continue;used.add(key);counts.set(p,n+1);plan.push(e);dfs(i+1);plan.pop();counts.set(p,n);used.delete(key);}}dfs(0);exact=!stopped;
 }else{
 const max=maxSends(s);offer(max.plan);
 // Grow feasible bundles from a partial plan; optimize whole target set, not donor order.
 function grow(seed){const selected=new Set(seed.map(([,p,k])=>m.byKey.get(JSON.stringify([p,k])))),sets=new Map(s.players.map(p=>[p,new Set()]));for(const id of selected)sets.get(m.slots[id].p).add(id);let plan=m.assign(selected);if(!plan)return [];
 while(selected.size<max.flow&&!outOfTime()){
 let choice=null,deltaBest=zero(order),pBest=null;
 for(const b of m.bundles){if(outOfTime())break;checks++;const old=sets.get(b.p),next=new Set([...old,...b.ids]);if(next.size===old.size||next.size>s.limit(b.p)||selected.size+next.size-old.size>max.flow)continue;
 const delta=sub(m.playerScore(b.p,next),m.playerScore(b.p,old));if(cmp(delta,deltaBest)<=0)continue;const candidate=m.assign(new Set([...selected,...b.ids]));if(candidate){choice=b;deltaBest=delta;pBest=candidate;}}
 if(!choice)break;for(const id of choice.ids){selected.add(id);sets.get(choice.p).add(id);}plan=pBest;}
 return plan;}
 offer(grow([]));
 // Rebuild after removing each selected recipient/card or all cards for one recipient.
 // Restart when improvement found; bounded and deterministic if check budget reached first.
 for(let pass=0;pass<3&&!outOfTime();pass++){const anchor=best;const seeds=[...anchor.map((_,i)=>anchor.filter((_,j)=>i!==j)),...new Set(anchor.map(e=>e[1]))].map(x=>typeof x==='string'?anchor.filter(e=>e[1]!==x):x);let improved=false;
 for(const seed of seeds){if(outOfTime())break;improved=offer(grow(seed))||improved;}if(!improved)break;}
 if(wide&&!outOfTime()){
  const anchor=best;for(let i=0;i<anchor.length&&!outOfTime();i++)for(let j=i+1;j<anchor.length&&!outOfTime();j++){offer(grow(anchor.filter((_,k)=>k!==i&&k!==j)));}
 }
 }
 return {plan:best,metrics:evaluate(s,best),score:bs,status:exact?'optimal_for_lab_objective':stopped?'bounded_limit':'heuristic_complete',checks,ms:performance.now()-start,baselineValid:evaluate(s,baseline).valid,objective:{diamondValue,order}};
}
