// Explicit experimental V4 path. No production imports, no storage.
import {prepare,evaluate} from './evaluator.mjs';
import {adapt} from './adapter.mjs';
import {elite,compare} from './elite.mjs';
import {REWARD_V2,isRewardV2} from './rewardProfile.mjs';
import {donorGuard} from './donorGuard.mjs';
export function rewardRank(m){
 if(!m.valid||!Number.isFinite(m.diamond_rewards)||!Number.isFinite(m.prepared_decks))throw Error('invalid v2 metrics');
 return [m.circles,m.ammo,m.threshold80,m.decks,m.prepared_decks,m.sends,m.long_wait,m.receivers,m.concentration===0?0:-m.concentration,m.engagement_credit];
}
export function selectRewardV2(c,candidates){
 if(!isRewardV2(c.rewardModel)||!Array.isArray(candidates)||!candidates.length)throw Error('invalid reward v2 candidates');
 const s=prepare(c);let best=null;
 for(const {name,plan} of candidates){const metrics=evaluate(s,plan);if(!metrics.valid)continue;const score=rewardRank(metrics);if(!best||compare(score,best.score)>0)best={name,plan:plan.map(e=>[...e]),metrics,score};}
 if(!best)throw Error('no legal candidate');
 return best;
}
// Keep legal V1 and optional old V4 as fallback candidates. Circles first; AMMO protected within equal circle count.
// Heuristic bounded search. Does not route into legacy hybrid guard or price diamonds as ammo.
export function runRewardV2(c,baseline,{references=[],budgetMs=2200}={}){
 if(!isRewardV2(c.rewardModel)||!Number.isFinite(budgetMs)||budgetMs<0||budgetMs>5000)throw Error('invalid reward v2 configuration');
 const s=prepare(c);if(!evaluate(s,baseline).valid)throw Error('invalid baseline');
 const candidates=[{name:'V1 baseline',plan:baseline},...references];
 const start=performance.now();
 if(budgetMs>0){
  // Replay the old selection and search as a reference using the original objective.
  const oldRank=m=>rewardRank(m).filter((_,i)=>i!==5);
  let oldSeed=null;
  for(const candidate of candidates){const m=evaluate(s,candidate.plan);if(m.valid&&(!oldSeed||compare(oldRank(m),oldSeed.score)>0))oldSeed={plan:candidate.plan,score:oldRank(m)};}
  const previous=elite(c,{baseline:oldSeed.plan,order:'reward-v2-before-donor',diamondValue:0,timeMs:budgetMs,initialMs:budgetMs*.65});
  candidates.push({name:'V4 reward v2 previous objective',plan:previous.plan});
  const newSeed=selectRewardV2(c,candidates);
  // Total nominal search is bounded (up to 8 seconds, below preview timeout of 10s).
  const extraBudget=Math.min(budgetMs,3000);
  const out=elite(c,{baseline:newSeed.plan,order:'reward-v2',diamondValue:0,timeMs:extraBudget,initialMs:extraBudget*.65});
  candidates.push({name:'V4 reward v2 donor objective',plan:out.plan});
 }
 const chosen=selectRewardV2(c,candidates),guard=donorGuard(s,chosen.plan,{rank:rewardRank});
 return {...chosen,plan:guard.plan,metrics:guard.metrics,score:rewardRank(guard.metrics),donorUtilization:{maximum:guard.maximum,before:chosen.plan.length,added:guard.added,checks:guard.checks,limited:guard.limited},ms:performance.now()-start,optimal:false,rewardModel:REWARD_V2};
}
// This entry point receives actual completed ordinary plans; does not execute V1 again.
export function compareRewardV2(input,legacyRows,{oldV4Rows,budgetMs=2200}={}){
 const a=adapt({...input,rewardModel:REWARD_V2}),baseline=a.fromLegacy(legacyRows);
 // Match the existing publication gate: unknown high-circle deck rewards are not zero-valued facts.
 for(const p of input.allMembers){const run=Number(p.krag??1);if(run<=5)continue;for(const t of input.allDecks){const v=t['nagroda_amunicja_k'+run];if((!Number.isSafeInteger(v)||v<0||v>1000000)&&t.karty.some(k=>!input.params.posiadane?.[p.id+'_'+t.id+'_'+k.nazwa]))throw Error('unknown high-circle deck reward');}}
 const references=oldV4Rows===undefined?[]:[{name:'old V4',plan:a.fromLegacy(oldV4Rows)}];
 const result=runRewardV2(a.c,baseline,{references,budgetMs});
 return {...result,rows:a.toPreview(result.plan),v1:evaluate(a.s,baseline),oldV4:references.length?evaluate(a.s,references[0].plan):null};
}
