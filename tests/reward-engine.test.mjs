import test from 'node:test';
import assert from 'node:assert/strict';
import {prepare,evaluate} from '../public/v4/evaluator.mjs';
import {model,optimize} from '../public/v4/optimizer.mjs';
import {REWARD_V2,LEGACY_REWARD_MODEL,MILESTONE_AMMO_V2,normalizeRewardModel,diamondMilestone,crosses} from '../public/v4/rewardProfile.mjs';
import {REWARD_V2 as uiV2,LEGACY_REWARD_MODEL as uiLegacy,MILESTONE_AMMO_V2 as uiAmmo,normalizeRewardModel as uiNormalize,diamondMilestone as uiDiamond,crosses as uiCrosses} from '../src/rewardProfile.mjs';
import {readFileSync} from 'node:fs';
import {rewardRank,selectRewardV2,runRewardV2,compareRewardV2} from '../public/v4/rewardEngineV2.mjs';
import {adapt} from '../public/v4/adapter.mjs';
import {donorGuard} from '../public/v4/donorGuard.mjs';
import {demoDay} from '../src/seasonRecorderPreview.mjs';
import {decodeSnapshot} from '../src/seasonRecorder.mjs';
import {validateRecord} from '../src/seasonRecorderSafety.mjs';
import {comparisonInput} from '../src/v4Safety.mjs';
import {analyze} from '../src/v4Analysis.mjs';
import {capturePublicationContext,prepareComparisonChoice,buildComparisonReceipt,buildClassicReceipt,explainPublication} from '../src/seasonRecorderPublicationLab.mjs';
import {buildCommittedRecord} from '../src/seasonRecorderIntegrationLab.mjs';
const cards=Array.from({length:135},(_,i)=>Math.floor(i/9)+1+':'+(i%9+1));
const G=Object.fromEntries(cards.map(k=>[k,'G']));
const cfg=(missing,dup,extra={})=>({kind:'G',missing,dup,cardTypes:G,rewards:Object.fromEntries(Array.from({length:15},(_,i)=>[i+1,100])),rewardModel:REWARD_V2,...extra});
const evaluatePlan=(c,p)=>evaluate(prepare(c),p);
const choose=(c,...plans)=>selectRewardV2(c,plans.map((plan,i)=>({name:String(i),plan})));
const fixture=()=>cfg({D:[],A:['1:1'],B:['2:1','3:1']},{D:['1:1','2:1']},{rewards:{1:100,2:5000,3:5000}});
test('full circle beats higher AMMO when there is a donor conflict',()=>{
 const c=fixture(),a=[['D','A','1:1']],b=[['D','B','2:1']];
 assert.equal(evaluatePlan(c,b).ammo,5000);assert.equal(evaluatePlan(c,a).ammo,100);
 assert.deepEqual(choose(c,b,a).plan,a);
 assert.deepEqual(runRewardV2(c,b,{references:[{name:'circle',plan:a}],budgetMs:0}).plan,a);
 const out=optimize(c,{baseline:b,order:'reward-v2',timeMs:1000,maxChecks:1000});
 assert.deepEqual(out.plan,a);
});
test('132/135 with two distinct available cards but no third: no special circle bonus',()=>{
 const c=cfg({D:[],E:[],A:['1:1','1:2','1:3'],B:['2:1','3:1']},{D:['1:1','2:1'],E:['1:2']},{rewards:{1:100,2:5000,3:100}});
 const partial=[['D','A','1:1'],['E','A','1:2']],normal=[['D','B','2:1'],['E','A','1:2']];
 assert.equal(evaluatePlan(c,partial).circles,0);assert.equal(evaluatePlan(c,partial).diamond_rewards,0);
 assert.deepEqual(choose(c,partial,normal).plan,normal);
});
test('all missing cards held by same donor cannot complete circle in one round',()=>{
 const c=cfg({D:[],A:['1:1','1:2','1:3']},{D:['1:1','1:2','1:3']});
 assert.equal(evaluatePlan(c,[['D','A','1:1'],['D','A','1:2'],['D','A','1:3']]).valid,false);
 const r=runRewardV2(c,[],{budgetMs:200});assert.equal(r.metrics.circles,0);assert.ok(r.plan.length<=1);
});
test('two available duplicates of the same missing card cannot close a two-card circle',()=>{
 const c=cfg({D:[],E:[],A:['1:1','1:2']},{D:['1:1'],E:['1:1']});
 assert.equal(evaluatePlan(c,[['D','A','1:1'],['E','A','1:1']]).valid,false);
 assert.equal(runRewardV2(c,[],{budgetMs:100}).metrics.circles,0);
});
test('wrong exchange type and receiver cap prevent artificial circles',()=>{
 const c=cfg({D:[],E:[],A:['1:1','1:2']},{D:['1:1'],E:['1:2']},{cardTypes:{...G,'1:2':'D'}});
 assert.equal(runRewardV2(c,[],{budgetMs:100}).metrics.circles,0);
 const d={...c,cardTypes:G,limits:{A:1}};assert.equal(runRewardV2(d,[],{budgetMs:100}).metrics.circles,0);
});
test('full circle with more than four missing cards is counted when feasible',()=>{
 const ks=cards.slice(0,5),missing={A:[]},dup={};missing.A=ks;
 for(let i=0;i<5;i++){missing['D'+i]=[];dup['D'+i]=[ks[i]];}
 const c=cfg(missing,dup),plan=ks.map((k,i)=>['D'+i,'A',k]);
 assert.equal(evaluatePlan(c,plan).circles,1);assert.equal(evaluatePlan(c,plan).priority_circles,0);
 assert.equal(runRewardV2(c,[],{budgetMs:500}).metrics.circles,1);
});
test('80 and 135 grant separate diamonds, variable milestone AMMO never counted',()=>{
 const c=cfg({D:[],A:cards.slice(79),B:['1:1'],C:cards.slice(119)},{D:[cards[79],'1:1',cards[119]]},{thresholds:{80:999999,120:999999,135:999999}});
 for(const [p,k,expected] of [['A',cards[79],1],['B','1:1',1],['C',cards[119],0]]){
  const m=evaluatePlan(c,[['D',p,k]]);assert.equal(m.diamond_rewards,expected);assert.equal(m.ammo_thresholds,0);
 }
});
test('milestone 80 beats other milestone at equal circles and AMMO; not if AMMO lower',()=>{
 const c=cfg({D:[],A:cards.slice(79),B:cards.slice(119)},{D:[cards[79],cards[119]]},{rewards:{8:0,9:0,10:0,14:0}});
 const a=[['D','A',cards[79]]],b=[['D','B',cards[119]]];assert.equal(evaluatePlan(c,a).ammo,evaluatePlan(c,b).ammo);assert.deepEqual(choose(c,b,a).plan,a);
 const d=cfg({D:[],A:cards.slice(79),B:['1:1','2:1']},{D:[cards[79],'1:1']},{rewards:{1:5000}});
 assert.deepEqual(choose(d,a,[['D','B','1:1']]).plan,[['D','B','1:1']]);
});
test('80 diamond is counted once even across several received cards',()=>{
 const ks=cards.slice(78),c=cfg({D:[],E:[],F:[],A:ks},{D:[ks[0]],E:[ks[1]],F:[ks[2]]});
 const m=evaluatePlan(c,[['D','A',ks[0]],['E','A',ks[1]],['F','A',ks[2]]]);assert.equal(m.diamond_rewards,1);assert.equal(m.threshold80,1);
});
test('already at 80 or 135 does not receive another milestone reward',()=>{
 const c=cfg({D:[],A:cards.slice(80),B:[]},{D:[cards[80]]});
 assert.equal(evaluatePlan(c,[['D','A',cards[80]]]).diamond_rewards,0);
 assert.equal(evaluatePlan(c,[]).diamond_rewards,0);
});
test('old threshold table and default metrics remain unchanged',()=>{
 const c=fixture(),p=[['D','A','1:1']],old={...c,rewardModel:LEGACY_REWARD_MODEL};delete old.thresholds;
 const m=evaluatePlan(old,p);assert.equal(m.ammo_thresholds,2000);assert.equal(m.ammo,2100);assert.equal(Object.hasOwn(m,'diamond_rewards'),false);
 const implicit={...old};delete implicit.rewardModel;assert.deepEqual(evaluatePlan(implicit,p),m);
});
test('v2 optimizer vector agrees with evaluator for each legal allocation',()=>{
 const c=fixture(),s=prepare(c),m=model(s,{order:'reward-v2'});
 for(const p of [[],...s.edges.map(x=>[x])])assert.deepEqual(m.score(p),rewardRank(evaluate(s,p)));
});
test('old scoring cannot be invoked accidentally with v2 and vice versa',()=>{
 const c=fixture();assert.throws(()=>model(prepare(c)));assert.throws(()=>model(prepare({...c,rewardModel:LEGACY_REWARD_MODEL}),{order:'reward-v2'}));
});
test('bounded candidate selection protects circle count then AMMO against both references',()=>{
 const c=fixture(),a=[['D','A','1:1']],b=[['D','B','2:1']];
 const out=runRewardV2(c,b,{references:[{name:'old',plan:a}],budgetMs:100});
 assert.equal(out.metrics.valid,true);assert.equal(out.metrics.circles,1);assert.equal(out.optimal,false);
});
const base=demoDay(0)[1],data=decodeSnapshot(base.snapshot),input=comparisonInput(data,base.kind);
test('v2 analysis matches evaluator on actual app-format fixture',()=>{
 const a=adapt({...input,rewardModel:REWARD_V2}),rows=base.plans.v4,m=evaluate(a.s,a.fromLegacy(rows)),b=analyze(input,rows,{rewardModel:REWARD_V2}).metrics;
 for(const k of Object.keys(b))assert.equal(m[k],b[k],k);
});
test('app-format path refuses incomplete high-circle rewards',()=>{
 const d=JSON.parse(JSON.stringify(data));d.czlonkowie[1].krag=8;
 assert.throws(()=>compareRewardV2(comparisonInput(d,base.kind),base.plans.v4,{budgetMs:0}),/unknown high-circle/);
});
test('historical records retain legacy model and original metrics',()=>{
 const r=explainPublication(base);assert.equal(r.rewardModel,LEGACY_REWARD_MODEL);assert.deepEqual(r.plans.v4.metrics,analyze(input,base.plans.v4).metrics);
});
test('v2 record declares version and report reproduces zero milestone AMMO',()=>{
 const r={...base,settings:{...base.settings,rewardModel:REWARD_V2}};
 assert.deepEqual(validateRecord(r),r);const a=explainPublication(r);
 assert.equal(a.rewardModel,REWARD_V2);assert.equal(a.plans.v4.metrics.ammo_thresholds,0);assert.ok(Object.hasOwn(a.plans.v4.metrics,'diamond_rewards'));
 assert.throws(()=>validateRecord({...r,settings:{...r.settings,rewardModel:'bogus'}}));
 assert.throws(()=>validateRecord({...r,settings:{...r.settings,thresholds:{80:123}}}));
});
test('v2 comparison receipt binds matching model across context, worker and commit',()=>{
 const at=Date.parse(base.at),seasonStart=Date.UTC(2026,0,1),signalAt=seasonStart+3600000,signal={engagement:Object.fromEntries(data.czlonkowie.map(p=>[String(p.id),.5])),coverage:0,observations:0};
 const context=capturePublicationContext({seasonId:base.seasonId,seasonStart,data,kind:base.kind,signal,signalAt,algorithmVersion:'reward-v2-lab',comparisonId:'reward',rewardModel:REWARD_V2});
 const done={comparisonId:'reward',rewardModel:REWARD_V2,status:'done',result:{phase:'final',v1:{valid:true},v4:{valid:true},rows1:base.plans.v1,rows4:base.plans.v4}};
 const choice=prepareComparisonChoice(context,done,'v4');
 const commit={status:'committed',category:'ordinary',seasonId:base.seasonId,seasonStart,roundId:'reward',at,before:data,signal,signalAt,rewardModel:REWARD_V2,exchange:{idRozpiski:'reward',data:base.at,typWymiany:base.kind,algorytm:'v4',wymiany:base.plans.v4}};
 assert.equal(buildCommittedRecord(buildComparisonReceipt(choice,commit)).settings.rewardModel,REWARD_V2);
 assert.throws(()=>prepareComparisonChoice(context,{...done,rewardModel:LEGACY_REWARD_MODEL},'v4'));
 assert.throws(()=>buildComparisonReceipt(choice,{...commit,rewardModel:LEGACY_REWARD_MODEL}));
 assert.throws(()=>buildClassicReceipt({...commit,exchange:{...commit.exchange,algorytm:'v1'}},{algorithmVersion:'classic'}));
});

test('unfinishable circle has no hidden tie-break against ordinary player',()=>{
 const c=cfg({D:[],A:['1:1','1:2','1:3'],B:cards.slice(0,40)},{D:['1:1']});
 const a=[['D','A','1:1']],b=[['D','B','1:1']];
 assert.deepEqual(rewardRank(evaluatePlan(c,a)),rewardRank(evaluatePlan(c,b)));
});
test('whole plan favors two completed circles over one with bigger AMMO',()=>{
 const c=cfg({D:[],E:[],A:['1:1'],B:['2:1'],C:['3:1','3:2']},{D:['1:1','3:1'],E:['2:1','3:2']},{rewards:{1:1,2:1,3:50000}});
 const a=[['D','A','1:1'],['E','B','2:1']],b=[['D','C','3:1'],['E','C','3:2']];
 assert.deepEqual(choose(c,b,a).plan,a);
 assert.equal(runRewardV2(c,b,{budgetMs:250}).metrics.circles,2);
});
test('optimizer rank matches evaluator on legal multi-card allocations with prepared decks and concentration',()=>{
 const c=cfg({D:[],E:[],F:[],A:['1:1','1:2','1:3'],B:['2:1','2:2']},{D:['1:1','2:1'],E:['1:2','2:2'],F:['1:3']},{cardTypes:{...G,'1:3':'D'},streak:{A:3},engagement:{A:.7,B:.8}});
 const s=prepare(c),m=model(s,{order:'reward-v2'});
 for(const a of [null,...s.edges])for(const b of [null,...s.edges]){const plan=[a,b].filter(Boolean),v=evaluate(s,plan);if(v.valid)assert.deepEqual(m.score(plan),rewardRank(v));}
});

test('React and static worker reward profiles are byte-identical and behavior matches',()=>{
 assert.equal(readFileSync(new URL('../src/rewardProfile.mjs',import.meta.url),'utf8'),readFileSync(new URL('../public/v4/rewardProfile.mjs',import.meta.url),'utf8'));
 assert.equal(uiV2,REWARD_V2);assert.equal(uiLegacy,LEGACY_REWARD_MODEL);assert.deepEqual(uiAmmo,MILESTONE_AMMO_V2);
 for(const model of [undefined,REWARD_V2,LEGACY_REWARD_MODEL])assert.equal(uiNormalize(model),normalizeRewardModel(model));
 for(let n=0;n<=135;n++){assert.equal(uiDiamond(n),diamondMilestone(n));assert.equal(uiCrosses(n-1,n,n),crosses(n-1,n,n));}
});

test('donor count before concentration: extra legal send is selected',()=>{
 const c=cfg({D:[],E:[],A:cards.slice(0,40)},{D:['1:1'],E:['1:2']});
 const a=[['D','A','1:1']],b=[...a,['E','A','1:2']];
 assert.deepEqual(choose(c,a,b).plan,b);
 const r=runRewardV2(c,a,{budgetMs:0});assert.equal(r.metrics.sends,2);assert.equal(r.donorUtilization.added,1);
});
test('guard rematches occupied donor to add a slot without removing existing recipient cards',()=>{
 const c=cfg({D:[],E:[],A:cards.slice(0,40)},{D:['1:1','1:2'],E:['1:1']});
 const a=[['D','A','1:1']],r=donorGuard(prepare(c),a,{rank:rewardRank});
 assert.equal(r.maximum,2);assert.equal(r.added,1);assert.deepEqual(r.plan,[['E','A','1:1'],['D','A','1:2']]);assert.deepEqual(a,[['D','A','1:1']]);
});
test('more sends cannot replace a full circle with ordinary cards',()=>{
 const c=cfg({D:[],E:[],A:['1:1','1:2'],B:cards.slice(0,40)},{D:['1:1','2:1'],E:['1:2','2:2']});
 const a=[['D','A','1:1'],['E','A','1:2']],b=[['D','B','2:1'],['E','B','2:2']];
 assert.deepEqual(choose(c,b,a).plan,a);
});
test('guard preserves receiver cap and rejects duplicate slots',()=>{
 const c=cfg({D:[],E:[],A:cards.slice(0,40)},{D:['1:1'],E:['1:2']},{limits:{A:1}});
 const r=donorGuard(prepare(c),[['D','A','1:1']],{rank:rewardRank});assert.equal(r.maximum,1);assert.equal(r.added,0);
 const d={...c,limits:{A:20},dup:{D:['1:1'],E:['1:1']}};
 assert.equal(donorGuard(prepare(d),[['D','A','1:1']],{rank:rewardRank}).maximum,1);
});
test('guard bounded budget preserves valid input and reports unresolved gap',()=>{
 const c=cfg({D:[],E:[],A:cards.slice(0,40)},{D:['1:1'],E:['1:2']});
 const a=[['D','A','1:1']],r=donorGuard(prepare(c),a,{rank:rewardRank,maxChecks:0});
 assert.deepEqual(r.plan,a);assert.equal(r.maximum,2);assert.equal(r.limited,true);
});
test('guard does not force raw matching maximum when it requires removing strategic slots',()=>{
 const c=cfg({D:[],E:[],F:[],A:['1:1','1:2'],B:cards.slice(0,40)},{D:['1:1','2:1'],E:['1:2'],F:['1:1']},{limits:{B:1}});
 const a=[['D','A','1:1'],['E','A','1:2']],r=donorGuard(prepare(c),a,{rank:rewardRank});
 assert.equal(r.metrics.circles,1);assert.equal(r.metrics.valid,true);
});

test('previous objective stays available as a reference without send count',()=>{
 const c=cfg({D:[],E:[],A:cards.slice(0,40)},{D:['1:1'],E:['1:2']});
 const s=prepare(c),p=[['D','A','1:1'],['E','A','1:2']];
 assert.deepEqual(model(s,{order:'reward-v2-before-donor'}).score(p),rewardRank(evaluate(s,p)).filter((_,i)=>i!==5));
});
test('a raw maximum requiring a strategic slot to be removed is not forced',()=>{
 const c=cfg({D:[],E:[],A:['1:1','2:1','2:2'],B:['3:1','3:2']},{D:['1:1','3:1'],E:['2:1']},{limits:{A:1}});
 const p=[['D','A','1:1']],r=donorGuard(prepare(c),p,{rank:rewardRank});
 assert.equal(r.maximum,2);assert.equal(r.added,0);assert.equal(r.metrics.decks,1);assert.deepEqual(r.plan,p);
});
