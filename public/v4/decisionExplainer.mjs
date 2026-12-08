// Read-only explanation of actual legal plans under the current reward objective.
import {evaluate,cardType,reward} from './evaluator.mjs';
import {rewardRank} from './rewardEngineV2.mjs';
import {maxSends} from './matching.mjs';
export const RANK_KEYS=Object.freeze(['circles','ammo','threshold80','decks','prepared_decks','sends','long_wait','receivers','concentration','engagement_credit']);
const METRICS=[...RANK_KEYS,'diamond_rewards'];
const deck=k=>Number(k.split(':')[0]);
function checked(s,p){const m=evaluate(s,p);if(!m.valid)throw Error('Nielegalna rozpiska analizy');return m;}
export function difference(selected,alternative){
 const a=rewardRank(selected),b=rewardRank(alternative),i=a.findIndex((v,j)=>v!==b[j]);
 return {outcome:i<0?'tie':a[i]>b[i]?'better':'worse',criterion:i<0?null:RANK_KEYS[i],delta:Object.fromEntries(METRICS.map(k=>[k,selected[k]-alternative[k]]))};
}
export function explainDecision(input,a,plans,{maxChecks=400,timeMs=200,perDonor=24}={}){
 const {s,c}=a,chosen=plans.next,base=checked(s,chosen),names=new Map(input.allMembers.map(p=>[String(p.id),p.nazwa]));
 const decks=[...input.allDecks].sort((x,y)=>Number(x.numer)-Number(y.numer)||String(x.id).localeCompare(String(y.id)));
 const references=['v1','old'].map(id=>({id,metrics:checked(s,plans[id]),...difference(base,checked(s,plans[id]))}));
 const grouped=new Map(),used=new Set();
 for(const e of chosen){used.add(e[0]);if(!grouped.has(e[1]))grouped.set(e[1],[]);grouped.get(e[1]).push(e);}
 const players=[...grouped].map(([p,rows])=>{
  const before=s.missing.get(p),received=new Set(rows.map(e=>e[2])),after=[...before].filter(k=>!received.has(k)),m=checked(s,rows);
  const closed=[],prepared=[];
  for(const d of new Set([...before].map(deck))){
   const old=[...before].filter(k=>deck(k)===d),left=after.filter(k=>deck(k)===d);
   if(!left.length)closed.push({name:decks[d-1].nazwa,ammo:reward(c,p,d)});
   else if(old.some(k=>cardType(c,k)===c.kind)&&!left.some(k=>cardType(c,k)===c.kind))prepared.push({name:decks[d-1].nazwa,remaining:left.length});
  }
  if(closed.length!==m.decks||prepared.length!==m.prepared_decks||closed.reduce((n,x)=>n+x.ammo,0)!==m.ammo)throw Error('Niespójne nagrody gracza');
  return {id:p,name:names.get(p),before:135-before.size,after:135-after.length,metrics:m,closed,prepared,rows:a.toPreview(rows)};
 }).sort((x,y)=>y.metrics.circles-x.metrics.circles||y.metrics.ammo-x.metrics.ammo||y.metrics.threshold80-x.metrics.threshold80||x.name.localeCompare(y.name,'pl'));
 for(const k of ['circles','ammo','threshold80','decks','prepared_decks','diamond_rewards','sends'])if(players.reduce((n,p)=>n+p.metrics[k],0)!==base[k])throw Error('Niespójna suma analizy');
 const maximum=maxSends(s).flow;
 const donors={maximum,used:chosen.length,eligible:s.donors.size,unusedEligible:s.players.filter(p=>s.donors.has(p)&&!used.has(p)).map(p=>names.get(p)),noLegalEdge:s.players.filter(p=>!s.donors.has(p)).map(p=>names.get(p)),unservedEligible:s.players.filter(p=>s.eligible.has(p)&&!grouped.has(p)).map(p=>names.get(p))};
 // Local counterfactuals only: remove one edge, or replace it with a legal edge from the same donor.
 // Do not infer search provenance or claim that a better multi-edge plan is impossible.
 const edgesByDonor=new Map();for(const e of s.edges){if(!edgesByDonor.has(e[0]))edgesByDonor.set(e[0],[]);edgesByDonor.get(e[0]).push(e);}
 const tasks=chosen.map((e,i)=>{
  const rest=chosen.filter((_,j)=>i!==j),removed=checked(s,rest),edges=(edgesByDonor.get(e[0])??[]).filter(x=>x[1]!==e[1]||x[2]!==e[2]);
  return {e,rest,removed,edges,inspected:0,legal:0,best:null};
 });
 // Allocate checks round-robin rather than exhausting the first donor's candidates.
 const start=performance.now();let checks=0;
 for(let round=0;round<perDonor;round++){
  let progressed=false;
  for(const t of tasks){
   if(checks>=maxChecks||performance.now()-start>=timeMs)break;
   if(t.inspected>=t.edges.length)continue;
   const edge=t.edges[t.inspected++];checks++;progressed=true;
   const v=evaluate(s,[...t.rest,edge]);if(!v.valid)continue;t.legal++;
   if(!t.best||difference(v,t.best.metrics).outcome==='better')t.best={row:a.toPreview([edge])[0],metrics:v};
  }
  if(!progressed||checks>=maxChecks||performance.now()-start>=timeMs)break;
 }
 const decisions=tasks.map(t=>({row:a.toPreview([t.e])[0],removal:{metrics:t.removed,...difference(base,t.removed)},replacement:t.best?{...t.best,...difference(base,t.best.metrics)}:null,inspected:t.inspected,legal:t.legal,total:t.edges.length,complete:t.inspected===t.edges.length}));
 return {version:1,metrics:base,references,players,donors,decisions,checks,limited:decisions.some(d=>!d.complete)};
}
