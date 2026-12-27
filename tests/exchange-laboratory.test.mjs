import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {comparePlans} from '../public/v4/compare-worker.mjs';
import {comparisonInput} from '../src/v4Safety.mjs';
import {V4_COMPARISON_DEFAULTS} from '../src/v4Controller.mjs';
import {canExportLab,createLabTrial,validateLabTrial,serializeLabTrial,parseLabTrial,labMetrics,labBatch,labVerdict,LAB_MAX_BYTES} from '../src/exchangeLaboratory.mjs';
const BASE='a'.repeat(40),NEW='b'.repeat(40),at=Date.UTC(2026,11,27),copy=x=>JSON.parse(JSON.stringify(x));
function fixture(i=0,kind='złote',settings={}){
 const talie=Array.from({length:15},(_,j)=>({id:'deck'+j,numer:j+1,nazwa:'Talia '+j,nagroda_amunicja:1000+i,karty:Array.from({length:9},(_,k)=>({nazwa:'Karta '+k,typ:k===0?'diamentowa':'złota'}))}));
 const czlonkowie=['Dawca','Odbiorca','Drugi'].map((nazwa,j)=>({id:String(j+1),nazwa,krag:1}));
 const posiadane={},duplikaty={},card=kind==='złote'?'Karta 1':'Karta 0';
 for(const p of czlonkowie)for(const t of talie)for(const c of t.karty)if(p.id==='1'||(p.id==='2'&&!(t.id==='deck0'&&c.nazwa===card)))posiadane[`${p.id}_${t.id}_${c.nazwa}`]=true;
 duplikaty[`1_deck0_${card}`]=true;
 const input=comparisonInput({talie,czlonkowie,posiadane,duplikaty},kind,{engagement:{'1':.5,'2':.8,'3':.4}},{strategy:'balanced',receiverIds:['1','2','3'],donorIds:['1','2','3'],requestedCounts:{},...settings});
 return {input,row:{od:'Dawca',do:'Odbiorca',talia:'Talia 0',karta:card,odId:'1',doId:'2',taliaId:'deck0'},other:{od:'Dawca',do:'Drugi',talia:'Talia 0',karta:card}};
}
function plan(input,rows){const m=labMetrics(input,rows);return {valid:true,ammo:m.ammo,ammo_decks:m.ammoDecks,circles:m.circles,decks:m.decks,sends:m.sends,receivers:m.receivers};}
function trial(i=0,observed=[],kind='złote',settings={}){const f=fixture(i,kind,settings);return createLabTrial({input:f.input,result:{status:'done',baselineMs:1,wallMs:2,result:{v1:plan(f.input,[]),v4:plan(f.input,observed),rows1:[],rows4:observed}},capturedAt:at+i,seasonId:'season',buildId:'build',sourceSha:BASE});}
const candidate=i=>fixture(i).row;
function makePairs(ts,base,cand){return ts.map((t,i)=>({input:t.input,status:'done',baseRows:base(i),candidateRows:cand(i)}));}
const judgement=(ts,ps,options={})=>labVerdict(ts,ps,{baseSha:BASE,candidateSha:NEW,...options});
test('export round-trip preserves effective filters, engagement, budget and names, strips worker IDs',()=>{
 const f=fixture(0,'złote',{receiverIds:['2'],donorIds:['1'],requestedCounts:{'2':1}}),t=trial(0,[f.row],'złote',{receiverIds:['2'],donorIds:['1'],requestedCounts:{'2':1}});
 assert.deepEqual(copy(parseLabTrial(serializeLabTrial(t))),copy(t));assert.deepEqual(copy(t.input),copy(f.input));assert.deepEqual(t.run.settings,V4_COMPARISON_DEFAULTS);
 assert.equal(t.observed.v4[0].odId,undefined);assert.equal(t.input.engagement['2'],.8);assert.equal(t.input.params.limitKartOsoby['2'],1);
 assert.deepEqual(labMetrics(t.input,t.observed.v4),{ammo:3000,ammoDecks:1000,circles:1,priorityCircles:1,decks:1,sends:1,receivers:1,preparedNew:0,covered:1});
});
test('diamond replay and legitimate zero are distinct from missing',()=>{const t=trial(0,[],'diamentowe');assert.equal(labMetrics(t.input,t.observed.v4).sends,0);assert.equal(labMetrics(t.input,[fixture(0,'diamentowe').row]).ammo,3000);delete t.observed.v4;assert.throws(()=>validateLabTrial(t));});
test('export rejects partial, cancelled, illegal, stale metrics and wrong worker IDs',()=>{
 const {input,row}=fixture(),v1=plan(input,[]),v4=plan(input,[row]);const opts={input,capturedAt:at,seasonId:'season',buildId:'build',sourceSha:BASE};const result={status:'done',baselineMs:1,wallMs:2,result:{v1,v4,rows1:[],rows4:[row]}};
 for(const status of ['timeout','cancelled','error','v4'])assert.throws(()=>createLabTrial({...opts,result:{...result,status}}));
 assert.throws(()=>createLabTrial({...opts,result:{...result,result:{...result.result,v4:{...v4,ammo:42}}}}));
 assert.throws(()=>createLabTrial({...opts,result:{...result,result:{...result.result,rows4:[{...row,doId:'3'}]}}}));
 assert.throws(()=>createLabTrial({...opts,result:{...result,result:{...result.result,rows4:[row,row]}}}));
});
test('reject missing input, changed policy/params, unrelated fields, unknown season reward and wrong type',()=>{
 for(const change of [t=>delete t.input.params.duplikaty,t=>{t.input.params.czlonkowie=[];},t=>{t.input.params.ignorujTrudne=true;},t=>{t.input.fairWait={};},t=>{t.input.engagement['99']=1;},t=>{t.input.params.typWymiany='event';},t=>{t.input.policy.requestedCounts['2']=3;},t=>{t.input.allMembers[1].krag=6;t.input.params.czlonkowie[1].krag=6;t.input.params.wszyscyCzlonkowie[1].krag=6;},t=>{t.secret='no';}]){const t=copy(trial());change(t);assert.throws(()=>validateLabTrial(t));}
});
test('reject duplicate donor, wrong card, recipient exclusion and zero cap',()=>{
 for(const change of [t=>{t.observed.v4=[candidate(0),candidate(0)].map(({od,do:d,talia,karta})=>({od,do:d,talia,karta}));},t=>{t.observed.v4=[{od:'Dawca',do:'Odbiorca',talia:'Talia 0',karta:'Karta 0'}];}]){const t=copy(trial());change(t);assert.throws(()=>validateLabTrial(t));}
 const t=trial(0,[],'złote',{receiverIds:['3'],requestedCounts:{'3':0}});assert.throws(()=>labMetrics(t.input,[candidate(0)]));assert.throws(()=>labMetrics(t.input,[fixture().other]));
});
test('reject unknown formats, dangerous keys, duplicate JSON members, oversized and invalid budgets',()=>{
 const t=trial();for(const change of [x=>{x.version=2;},x=>{x.run.settings.budgetMs=999;},x=>{x.run.wallMs=0;},x=>{x.input.params.posiadane=JSON.parse('{"__proto__":true}');},x=>{x.build.sourceSha='wrong';}]){const c=copy(t);change(c);assert.throws(()=>validateLabTrial(c));}
 assert.throws(()=>parseLabTrial(serializeLabTrial(t).replace('"version":1','"version":2,"version":1')));assert.throws(()=>parseLabTrial('x'.repeat(LAB_MAX_BYTES+1)));assert.throws(()=>parseLabTrial('{broken'));
});
test('unknown version and duplicate/conflicting batches cannot produce a positive verdict',()=>{
 const t=trial(),dup=copy(t);dup.capturedAt++;assert.equal(labBatch([t,dup]).duplicates,1);const conflict=trial(0,[candidate(0)]);assert.equal(labBatch([t,conflict]).conflicts,1);
 const missing=copy(t);missing.build.sourceSha=null;assert.equal(labBatch([missing]).compatible,false);assert.equal(labBatch([t,trial(1,[],'diamentowe')]).compatible,false);assert.throws(()=>labBatch(Array(31).fill(t)));
});
test('three repeatable no-loss improvements produce worth, single improvement does not',()=>{
 const ts=[0,1,2].map(i=>trial(i));let v=judgement(ts,makePairs(ts,()=>[],i=>[candidate(i)]));assert.equal(v.status,'worth');assert.equal(v.changes.circles,3);assert.equal(v.changes.ammo,9003);
 v=judgement(ts,makePairs(ts,()=>[],i=>i===0?[candidate(i)]:[]));assert.equal(v.status,'insufficient');assert.equal(judgement(ts.slice(0,2),makePairs(ts.slice(0,2),()=>[],i=>[candidate(i)])).status,'insufficient');
});
test('tradeoff cannot be hidden by totals; same metrics no improvement; same SHA never worth',()=>{
 const ts=[trial(),trial(1,[candidate(1)]),trial(2)];const ps=makePairs(ts,i=>i===1?[candidate(i)]:[],i=>i===1?[]:[candidate(i)]);assert.equal(judgement(ts,ps).status,'tradeoff');assert.equal(judgement(ts,ps,{candidateSha:BASE}).status,'parity');
 const same=makePairs(ts,i=>i===1?[candidate(i)]:[],i=>i===1?[candidate(i)]:[]);assert.equal(judgement(ts,same).status,'not-worth');
});
test('baseline drift, duplicate pairs, wrong SHA, failed or mismatched replay block recommendation',()=>{
 const ts=[0,1,2].map(i=>trial(i));const ps=makePairs(ts,i=>[candidate(i)],i=>[candidate(i)]);assert.equal(judgement(ts,ps).drift,3);assert.equal(judgement(ts,ps).status,'insufficient');
 const ok=makePairs(ts,()=>[],i=>[candidate(i)]);assert.equal(judgement(ts,[ok[0],ok[0],ok[2]]).status,'insufficient');assert.equal(judgement(ts,ok,{baseSha:NEW}).status,'insufficient');assert.equal(judgement(ts,[{...ok[0],status:'timeout'},ok[1],ok[2]]).status,'insufficient');const wrong=copy(ok);wrong[2].candidateRows=[fixture(2,'diamentowe').row];assert.equal(judgement(ts,wrong).status,'insufficient');
});
test('export gate hides action for stale, invalid, non-BALANCED, non-live and partial results',()=>{
 const good={enabled:true,seasonId:'season',key:'key',status:'done',strategy:'balanced',missingRewards:0,publishing:false,result:{key:'key',status:'done',labSeasonId:'season',result:{v1:{valid:true},v4:{valid:true}}}};
 assert.equal(canExportLab(good),true);for(const patch of [{enabled:false},{seasonId:null},{seasonId:'other'},{key:'new'},{status:'timeout'},{strategy:'fair-play'},{missingRewards:1},{publishing:true},{result:null},{result:{...good.result,status:'timeout'}}])assert.equal(canExportLab({...good,...patch}),false);
});
test('worker output from pinned V1 and actual V4 round-trips with shared AMMO and preparation metrics',()=>{
 const ctx=vm.createContext({console,performance});vm.runInContext(readFileSync(new URL('../public/algorytmy.js',import.meta.url),'utf8'),ctx);
 for(const kind of ['złote','diamentowe']){const {input}=fixture(0,kind,{receiverIds:['2'],donorIds:['1'],requestedCounts:{'2':1}});const legacy=ctx.generujAlgorytm(input.params),result=comparePlans(input,legacy,()=>{},V4_COMPARISON_DEFAULTS.budgetMs);const t=createLabTrial({input,result:{status:'done',baselineMs:1,wallMs:2,result},capturedAt:at,seasonId:'season',buildId:'build',sourceSha:BASE});const replay=parseLabTrial(serializeLabTrial(t));assert.equal(labMetrics(replay.input,replay.observed.v4).ammo,result.v4.ammo);assert.equal(labMetrics(replay.input,replay.observed.v4).preparedNew,result.smartAmmo.v4.prepared);assert.equal(result.v4.sends,1);}
});
test('a lost individual manual target is not hidden by equal total coverage',()=>{
 const settings={requestedCounts:{'2':1,'3':1}};const ts=[0,1,2].map(i=>trial(i,[fixture(i).other],'złote',settings));
 const ps=makePairs(ts,i=>[fixture(i).other],i=>[fixture(i).row]);const v=judgement(ts,ps);assert.equal(v.status,'tradeoff');assert.equal(v.changes.covered,0);assert.equal(v.targetLoss,3);
});
