// Read-only private TIME MACHINE backtest. Never commit the input or print player data.
// node scripts/reward-backtest.mjs /path/to/private.json [budgetMs=1500] [indices=2,4,5,6,7,8]
import {readFileSync} from 'node:fs';
import {comparisonInput} from '../src/v4Safety.mjs';
import {comparePlans} from '../public/v4/compare-worker.mjs';
import {compareRewardV2} from '../public/v4/rewardEngineV2.mjs';
import {adapt} from '../public/v4/adapter.mjs';
import {evaluate} from '../public/v4/evaluator.mjs';
import {REWARD_V2} from '../public/v4/rewardProfile.mjs';
const file=process.argv[2],budgetMs=Number(process.argv[3]??1500),indices=(process.argv[4]??'2,4,5,6,7,8').split(',').map(Number);
if(!file||!Number.isFinite(budgetMs)||budgetMs<1||budgetMs>5000||indices.some(i=>!Number.isInteger(i)||i<0)||new Set(indices).size!==indices.length)throw Error('invalid arguments');
const doc=JSON.parse(readFileSync(file,'utf8'));
if(doc.typ!=='family-time-machine'||doc.wersja!==1||!Array.isArray(doc.snapshots))throw Error('invalid export');
const quiet={log(){},warn(){},error(){},debug(){},info(){},time(){},timeEnd(){},table(){}};
const legacy=new Function('console',readFileSync(new URL('../public/algorytmy.js',import.meta.url),'utf8')+';return generujAlgorytm;')(quiet);
const compact=m=>Object.fromEntries(['valid','circles','ammo','ammo_decks','ammo_thresholds','threshold80','diamond_rewards','decks','prepared_decks','receivers','sends','concentration'].map(k=>[k,m[k]]));
const results=[];
for(const i of indices){
 const snap=doc.snapshots[i];if(!snap?.collection)throw Error('snapshot absent');
 for(const kind of ['złote','diamentowe']){
  const input=comparisonInput(snap.collection,kind),v1=legacy(input.params),old=comparePlans(input,v1,()=>{},budgetMs);
  const a=adapt({...input,rewardModel:REWARD_V2}),oldMetrics=evaluate(a.s,a.fromLegacy(old.rows4)),v1Metrics=evaluate(a.s,a.fromLegacy(old.rows1));
  const next=compareRewardV2(input,old.rows1,{oldV4Rows:old.rows4,budgetMs});
  if(!oldMetrics.valid||!v1Metrics.valid||!next.metrics.valid)throw Error('invalid plan');
  for(const reference of [oldMetrics,v1Metrics])if(next.metrics.circles<reference.circles||(next.metrics.circles===reference.circles&&next.metrics.ammo<reference.ammo))throw Error('lexicographic regression');
  results.push({i,kind,v1:compact(v1Metrics),oldV4:compact(oldMetrics),newV4:compact(next.metrics),oldModelV4:compact(old.v4),ms:next.ms});
 }
}
console.log(JSON.stringify({budgetMs,results},null,2));
