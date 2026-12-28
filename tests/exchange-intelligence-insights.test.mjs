import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareInsightRecords,selectInsightRecords,analyzeExchangeInsights,buildExchangeAdvice} from '../src/exchangeIntelligenceInsights.mjs';

const a={sends:10,receivers:6,maxReceived:3,decks:4,circles:1,prepared:1,ammo:40000};
const b={sends:10,receivers:7,maxReceived:2,decks:5,circles:2,prepared:0,ammo:45000};
const final={sends:9,confirmed:7,unknown:1};
const scope={allowedDonors:12,allowedReceivers:15,activeEventDecks:null,eventLastRound:null};
const loadsA=[3,2,2,1,1,1],loadsB=[2,2,2,1,1,1,1];
const targetsA={players:2,cards:4,fulfilled:1,allocated:3,zeroLimits:1};
const targetsB={players:2,cards:4,fulfilled:2,allocated:4,zeroLimits:1};
const details=(kind='diamentowe')=>{
 const tiers1=kind==='event'?[{priority:10,count:1},{priority:5,count:3}]:null;
 const tiers4=kind==='event'?[{priority:10,count:2},{priority:3,count:3}]:null;
 return {plan:{loads:loadsB,scope:kind==='event'?{...scope,activeEventDecks:3,eventLastRound:false}:scope,targets:targetsB,previewTiers:tiers4},
  previewComparison:{v1:{loads:loadsA,targets:targetsA,tiers:tiers1},v4:{loads:loadsB,targets:targetsB,tiers:tiers4}},
  final:{loads:[2,2,1,1,1,1,1],signatureChanged:true,logged:{confirmations:7,reversals:1,replacements:1,removals:1}}};
};
function row(id=1,extra={}){
 return {roundId:'r'+id,kind:'diamentowe',seasonId:'s1',eventEpoch:null,publishedAt:100+id,closedAt:200+id,
  plan:{...b},final:{...final},algorithm:'v4',strategy:'balanced',buildId:'build1',serverSha:'a'.repeat(40),
  comparison:{v1:{...a},v4:{...b}},details:details(),...extra};
}
function pair(id,v1,v4,extra={}){return row(id,{plan:{...v4},comparison:{v1:{...v1},v4:{...v4}},details:null,...extra});}
const event=(id=1,extra={})=>row(id,{kind:'event',algorithm:'event-v4',eventEpoch:'e1',plan:{...b,ammo:null},comparison:{v1:{...a,ammo:null},v4:{...b,ammo:null}},details:details('event'),...extra});
const prepare=xs=>prepareInsightRecords(xs);
const selection=(xs,kind='diamentowe',period='30',seasonId='s1')=>selectInsightRecords(prepare(xs),{kind,period,seasonId});
const analyze=(xs,kind='diamentowe')=>analyzeExchangeInsights(selection(xs,kind),kind);
const metric=(r,key)=>r.groups[0].metrics.find(m=>m.key===key);

test('one pair shows a real positive difference but only observation; no zero imputation',()=>{
 const r=analyze([row()]);assert.equal(r.pairs,1);
 assert.deepEqual([metric(r,'ammo').a,metric(r,'ammo').b,metric(r,'ammo').delta,metric(r,'ammo').status],[40000,45000,5000,'observation']);
 assert.equal(metric(r,'circles').delta,1);assert.equal(r.groups[0].tradeoffs,1);
 assert.equal(metric(r,'prepared').b,0);assert.equal(metric(r,'prepared').wins1,1);
 assert.ok(metric(r,'ammo').opposing.some(x=>x.label==='Przygotowane do 4 braków'&&x.count===1));
});
test('3 distinct wins in same proven context classify repeated direction, without implying optimality',()=>{
 const r=analyze([row(1),row(2),row(3)]);
 assert.equal(r.groups.length,1);assert.equal(metric(r,'ammo').status,'positive');assert.equal(metric(r,'prepared').status,'investigate');assert.equal(metric(r,'sends').status,'equal');
 assert.equal(metric(r,'ammo').count,3);assert.equal(metric(r,'ammo').delta,15000);
});
test('mixed outcomes are flagged even when totals strongly favor one side',()=>{
 const r=analyze([row(1),row(2),pair(3,{...a,ammo:46000},b)]);
 assert.equal(metric(r,'ammo').status,'mixed');assert.equal(metric(r,'ammo').delta,9000);assert.equal(metric(r,'ammo').wins1,1);
});
test('3 comparisons but only 2 wins and one tie remain observation',()=>{
 const r=analyze([row(1),row(2),pair(3,{...a,ammo:b.ammo},b)]);
 assert.equal(metric(r,'ammo').status,'observation');assert.equal(metric(r,'ammo').ties,1);
});
test('null vs zero independently per metric and no pair on unbound selected plan',()=>{
 const r=analyze([pair(1,{...a,ammo:null,prepared:0},{...b,ammo:0,prepared:0}),row(2,{plan:{...b,ammo:999}})]);
 assert.equal(r.pairs,1);assert.equal(metric(r,'ammo').count,0);assert.equal(metric(r,'ammo').a,null);
 assert.equal(metric(r,'prepared').count,1);assert.equal(metric(r,'prepared').delta,0);assert.equal(metric(r,'prepared').ties,1);
});
test('one-sided null is excluded, real paired zero preserved',()=>{
 const r=analyze([pair(1,{...a,ammo:0},{...b,ammo:0}),pair(2,{...a,ammo:null},{...b,ammo:0})]);
 assert.equal(metric(r,'ammo').count,1);assert.equal(metric(r,'ammo').a,0);assert.equal(metric(r,'ammo').b,0);
});
test('legacy history contributes only final and no invented plan or pair',()=>{
 const r=analyze([row(1,{plan:null,comparison:null,details:null,algorithm:'v1',strategy:null,buildId:null})]);
 assert.equal(r.pairs,0);assert.equal(r.summary.planned.ammo.total,null);assert.equal(r.summary.realization.confirmed,7);
});
test('duplicate canonical full records counted once before selection, conflicts rejected across types',()=>{
 const x=row(1),changed=row(2);const cross={...event(3),roundId:changed.roundId};
 const p=prepare([x,Object.fromEntries(Object.entries(x).reverse()),changed,cross]);
 assert.equal(p.duplicates,1);assert.equal(p.conflicts,1);assert.equal(p.records.length,1);
 assert.equal(analyzeExchangeInsights(selectInsightRecords(p,{kind:'diamentowe',period:'30'}),'diamentowe').pairs,1);
});
test('differing metadata in duplicate quarantines ID, malformed duplicate also quarantines',()=>{
 const p=prepare([row(1),row(1,{strategy:'fair-play'}),row(2),row(2,{final:{sends:2,confirmed:3,unknown:0}})]);
 assert.equal(p.records.length,0);assert.equal(p.conflicts,2);assert.equal(p.invalid,1);
});
test('different strategies, seasons, builds and server revisions never combine into trend',()=>{
 const r=analyze([row(1),row(2,{strategy:'fair-play'}),row(3,{seasonId:'s2'}),row(4,{buildId:'build2'}),row(5,{serverSha:'b'.repeat(40)})]);
 assert.equal(r.groups.length,5);assert.ok(r.groups.every(g=>g.metrics.find(m=>m.key==='ammo').status==='observation'));
});
test('missing version, strategy or season allows isolated observations only',()=>{
 const r=analyze([row(1,{buildId:null}),row(2,{buildId:null}),row(3,{serverSha:null}),row(4,{strategy:null}),row(5,{seasonId:null})]);
 assert.equal(r.groups.length,5);assert.ok(r.groups.every(g=>!g.complete&&g.count===1));
});
test('EVENT separates epoch, phase and deck-count contexts; no AMMO metric',()=>{
 const d=details('event');d.plan.scope.eventLastRound=true;
 const e=details('event');e.plan.scope.activeEventDecks=4;
 const r=analyze([event(1),event(2,{eventEpoch:'e2'}),event(3,{details:d}),event(4,{details:e}),event(5,{eventEpoch:null}),event(6,{eventEpoch:null})],'event');
 assert.equal(r.groups.length,6);assert.ok(r.groups.every(g=>!g.metrics.some(m=>m.key==='ammo')));
 assert.equal(r.groups.filter(g=>!g.complete).length,2);
});
test('EVENT full priority buckets: absent bucket is zero only with both complete sides',()=>{
 const r=analyze([event(1)],'event'),g=r.groups[0];
 assert.equal(g.tiers.covered,1);
 assert.deepEqual(g.tiers.metrics,[{priority:10,a:1,b:2},{priority:5,a:3,b:0},{priority:3,a:0,b:3}]);
 const d=details('event');d.previewComparison.v1.tiers=null;
 const q=analyze([event(1,{details:d})],'event');assert.equal(q.groups[0].tiers.covered,0);assert.deepEqual(q.groups[0].tiers.metrics,[]);
});
test('detailed target metrics compare only same positive targets and concentration averaged per pair',()=>{
 const r=analyze([row()]);assert.equal(metric(r,'targets').a,1);assert.equal(metric(r,'targets').b,2);
 assert.equal(metric(r,'targetCards').delta,1);
 assert.equal(r.groups[0].concentration.a,0.3);assert.equal(r.groups[0].concentration.b,0.2);
 const d=details();d.previewComparison.v1.targets={...targetsA,cards:5};
 assert.equal(metric(analyze([row(1,{details:d})]),'targets').count,0);
});
test('observed anonymized distribution and manual targets use correct independent denominators',()=>{
 const r=analyze([row(1),row(2,{details:null})]);
 assert.deepEqual(r.observed.loads,{covered:1,topShare:0.2,threePlus:0,recipients:7});
 assert.deepEqual(r.observed.donors,{covered:1,sends:10,allowed:12});
 assert.deepEqual(r.observed.targets,{covered:1,players:2,fulfilled:2,cards:4,allocated:4});
 assert.deepEqual(r.observed.changed,{covered:1,count:1});
 assert.deepEqual(r.observed.logs,{covered:1,replacements:1,removals:1,reversals:1});
});
test('closed final confirmation counts independent of plan and exclude open or unknown',()=>{
 const r=analyze([row(1),row(2,{closedAt:null,final:null}),row(3,{final:{sends:3,confirmed:0,unknown:3},details:null}),row(4,{final:null,details:null})]);
 assert.equal(r.summary.closed,3);assert.equal(r.summary.realization.covered,2);
 assert.equal(r.summary.realization.confirmed,7);assert.equal(r.summary.realization.rate,7/8);assert.equal(r.summary.realization.unknown,4);
 assert.equal(r.observed.changed.covered,1);
});
test('unmeasured activity is null, not zero; known zero changes and targets exclusions handled',()=>{
 const d=details();d.plan.targets={players:0,cards:0,fulfilled:0,allocated:0,zeroLimits:2};d.previewComparison=null;d.final.signatureChanged=false;d.final.logged={confirmations:0,reversals:0,replacements:0,removals:0};
 const r=analyze([row(1,{details:d})]);assert.equal(r.observed.changed.count,0);assert.equal(r.observed.logs.replacements,0);assert.equal(r.observed.targets.covered,0);assert.equal(r.observed.targets.fulfilled,null);
 const empty=analyze([]);assert.equal(empty.pairs,0);assert.equal(empty.observed.loads.threePlus,null);assert.equal(empty.observed.changed.count,null);
});
test('period/season filters after normalization, newest first, never exclude conflicts after slicing',()=>{
 const rows=Array.from({length:40},(_,i)=>row(i+1,{seasonId:i%2?'s2':'s1'}));
 assert.equal(selection(rows,'diamentowe','7').length,7);assert.equal(selection(rows,'diamentowe','7')[0].roundId,'r40');
 assert.equal(selection(rows,'diamentowe','30').length,30);assert.equal(selection(rows,'diamentowe','season').length,20);assert.equal(selection(rows,'diamentowe','season',null).length,0);
});
test('selected V1 plan correctly binds V1 even if V4 has higher totals',()=>{
 const r=analyze([pair(1,a,b,{algorithm:'v1',plan:a})]);assert.equal(r.pairs,1);assert.equal(metric(r,'ammo').delta,5000);
 const q=analyze([row(1,{algorithm:'v3'})]);assert.equal(q.pairs,0);
});
test('same-row tradeoffs not invented from unrelated available metrics',()=>{
 const r=analyze([pair(1,{...a,ammo:40000,prepared:null},{...b,ammo:60000,prepared:null}),pair(2,{...a,ammo:null,prepared:1},{...b,ammo:null,prepared:0})]);
 assert.ok(!metric(r,'ammo').opposing.some(x=>x.label==='Przygotowane do 4 braków'));
});
test('known zero confirmation rate not confused with all unknown',()=>{
 const r=analyze([row(1,{final:{sends:5,confirmed:0,unknown:0},details:null})]);
 assert.equal(r.summary.realization.rate,0);
 const q=analyze([row(1,{final:{sends:5,confirmed:0,unknown:5},details:null})]);
 assert.equal(q.summary.realization.rate,null);
});
test('unknown build never aggregates, malformed date dropped and input untouched',()=>{
 const one=row(1);const before=JSON.stringify(one);const p=prepare([one,row(2,{publishedAt:Number.MAX_SAFE_INTEGER,closedAt:null,final:null})]);
 assert.equal(p.invalid,1);assert.equal(JSON.stringify(one),before);analyzeExchangeInsights(p.records,'diamentowe');assert.equal(JSON.stringify(one),before);
});
test('200-record maximum archive remains deterministic and counts only selected rows',()=>{
 const input=Array.from({length:200},(_,i)=>row(i+1));const r=analyze(input);assert.equal(r.pairs,30);assert.equal(metric(r,'ammo').delta,150000);
 assert.deepEqual(r,analyze(input.reverse()));
});

test('advisor puts repeated weaknesses first, separates advantages and does not mutate evidence',()=>{
 const g=analyze([row(1),row(2),row(3)]).groups[0], before=JSON.stringify(g);
 const advice=buildExchangeAdvice(g);
 assert.deepEqual(advice.issues.map(m=>m.key),['prepared']);
 assert.equal(advice.visible[0].key,'prepared');
 assert.ok(advice.good.some(m=>m.key==='ammo'));
 assert.equal(JSON.stringify(g),before);
});
test('advisor never recommends changes from a single pair or missing provenance',()=>{
 for(const g of [analyze([row()]).groups[0],analyze([row(1,{buildId:null}),row(2,{buildId:null})]).groups[0]]){
  const advice=buildExchangeAdvice(g);
  assert.equal(advice.incomplete,true);assert.equal(advice.issues.length,0);assert.equal(advice.good.length,0);
  assert.ok(advice.watch.some(m=>m.key==='prepared'));
 }
});
test('mixed results remain watch signals even when net values favor V4',()=>{
 const g=analyze([row(1),row(2),pair(3,{...a,ammo:46000},b)]).groups[0];
 const advice=buildExchangeAdvice(g);
 assert.ok(advice.watch.some(m=>m.key==='ammo'));assert.ok(!advice.good.some(m=>m.key==='ammo'));
});
test('advisor caps primary alerts at three, only prioritizes repeated losses, keeps exact evidence',()=>{
 const g=analyze([1,2,3].map(i=>pair(i,{...a,circles:3,prepared:2,decks:6,ammo:60000},{...b}))).groups[0];
 const advice=buildExchangeAdvice(g);
 assert.deepEqual(advice.visible.map(m=>m.key),['ammo','circles','decks']);
 assert.equal(advice.issues.length,4);assert.equal(advice.visible[0],g.metrics.find(m=>m.key==='ammo'));
});
test('advisor handles no data, known zero and EVENT without inventing AMMO',()=>{
 assert.equal(buildExchangeAdvice(undefined).incomplete,true);
 assert.deepEqual(buildExchangeAdvice(undefined).visible,[]);
 const g=analyze([event(1),event(2),event(3)],'event').groups[0];
 const advice=buildExchangeAdvice(g);
 assert.ok([...advice.issues,...advice.watch,...advice.good].every(m=>m.key!=='ammo'));
 const z=analyze([1,2,3].map(i=>pair(i,{...a,ammo:null,prepared:0},{...b,ammo:0,prepared:0}))).groups[0];
 assert.equal(buildExchangeAdvice(z).incomplete,true);
 assert.ok(!buildExchangeAdvice(z).visible.some(m=>m.key==='ammo'||m.key==='prepared'));
});

test('group names the published side so the other one can be shown as a simulation',()=>{
 assert.equal(analyze([row()]).groups[0].published,'v4');
 assert.equal(analyze([event()],'event').groups[0].published,'v4');
 const v1=row(2,{algorithm:'v1',plan:{...a},details:null});
 assert.equal(analyze([v1]).groups[0].published,'v1');
 assert.equal(analyze([row(),v1]).groups[0].published,null);
});
