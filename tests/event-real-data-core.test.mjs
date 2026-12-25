import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import manifest from '../scripts/family-tester-config.cjs';
import {syntheticBackup} from './event-real-data-fixture.mjs';
import {strictJSON,loadRealBackup,suggestedSeasonStart,historyContext,makeComparison,metrics,compareReports,eventBaselineParams,rowSignature} from './event-real-data-core.mjs';
const backup=()=>syntheticBackup();
const load=b=>loadRealBackup(JSON.stringify(b??backup()));
const approved=b=>({start:b.main.eventMembershipV1.approvals[0].seasonStart,confirmed:true});
const runWorker=(code,message)=>{
 const ctx={};ctx.globalThis=ctx;ctx.self=ctx;let output;ctx.postMessage=value=>{output=JSON.parse(JSON.stringify(value));};
 vm.createContext(ctx);new vm.Script(code).runInContext(ctx,{timeout:5000});
 ctx.payload=message;new vm.Script('onmessage({data:payload})').runInContext(ctx,{timeout:45000});return output;
};
test('strict JSON rejects duplicate escaped keys, forbidden keys and invalid JSON',()=>{
 for(const t of ['{"a":1,"a":2}','{"a":1,"\\u0061":2}','{"x":{"__proto__":1}}','[{"constructor":1}]','{','{"x":'+ '['.repeat(101)+'0'+']'.repeat(101)+'}'])assert.throws(()=>strictJSON(t));
 assert.deepEqual(strictJSON('{"a":"text: \\"a\\"","b":[{"a":1}]}'),{a:'text: "a"',b:[{a:1}]});
});
test('existing importer accepts full snapshot, strips unrelated sections, never mutates file',()=>{
 let b=backup();b.chat={secret:'NOT RETAINED'};b.main.extra='NOT RETAINED';b.main.posiadane={x:'NOT RETAINED'};
 const original=JSON.stringify(b),out=load(b);assert.equal(JSON.stringify(b),original);
 assert.equal(out.prepared.data.members.length,8);assert.equal(out.history.length,1);assert.ok(!JSON.stringify(out).includes('NOT RETAINED'));
});
test('bad snapshot fails closed: version, missing section, duplicate IDs, bad epoch, card and byte limit',()=>{
 for(const alter of [b=>b.wersja='1.0',b=>delete b.event,b=>delete b.event.posiadaneEvent,b=>b.event.eventEpoch='legacy',b=>b.main.czlonkowie[1].id=b.main.czlonkowie[0].id,b=>b.event.duplikatyEvent['P1_T1_Karta 1']=true,b=>b.event.talieEvent[0].karty[1].nazwa=b.event.talieEvent[0].karty[0].nazwa]){const b=backup();alter(b);assert.throws(()=>load(b));}
 assert.throws(()=>loadRealBackup(' '.repeat(20_000_001)),/20 MB/);
});
test('neutral is not zero history; confirmed history derives streak from exact season',()=>{
 const b=backup(),loaded=load(b);const neutral=makeComparison(loaded);assert.equal(neutral.history,null);assert.deepEqual(neutral.waitStreak,{});
 const ctx=historyContext(loaded,approved(b));assert.equal(ctx.fair.rounds,1);assert.equal(ctx.fair.waitStreak.P2,0);assert.equal(ctx.fair.waitStreak.P1,1);
 const result=makeComparison(loaded,{mode:'history',...approved(b)});assert.equal(result.history.approvals,8);assert.equal(result.history.observed,8);
});
test('missing history, malformed nested JSON, conflict, missing season, invalid membership and unconfirmed date block history only',()=>{
 for(const modify of [b=>delete b.historia,b=>b.historia.historia='{"a":1,"a":2}',b=>delete b.gangi,b=>b.main.eventMembershipV1.approvals[0].nickname='WRONG',b=>{const h=JSON.parse(b.historia.historia);h[0].potwierdzonychCount=0;b.historia.historia=JSON.stringify(h);},b=>b.main.aktywnaWymiana={typWymiany:'event'}]){
  const b=backup(),a=approved(b);modify(b);const l=load(b);assert.doesNotThrow(()=>makeComparison(l));assert.throws(()=>makeComparison(l,{mode:'history',...a}));
 }
 const b=backup();assert.throws(()=>historyContext(load(b),{...approved(b),confirmed:false}));assert.throws(()=>historyContext(load(b),{...approved(b),start:b.main.eventMembershipV1.approvals[0].seasonStart+1}));
});
test('explicit empty archive is distinct from unavailable',()=>{
 const b=backup();b.historia.historia='[]';const s=makeComparison(load(b),{mode:'history',...approved(b)});assert.equal(s.history.rounds,0);assert.equal(s.history.observed,0);
});
test('same restrictions and limits produce matching V1 parameters and V4 snapshot',()=>{
 const l=load(),s=makeComparison(l,{receiverIds:['P1','P2'],donorIds:['P5','P6','P7','P8'],activeDeckIds:['T1'],receiveLimits:{P1:4,P2:0}});
 const v=eventBaselineParams(s.data,s.input);assert.deepEqual(v.czlonkowie.map(x=>x.id),['P1','P2']);assert.deepEqual(v.wszyscyCzlonkowie.map(x=>x.id),['P5','P6','P7','P8']);assert.deepEqual(v.talie.map(x=>x.id),['T1']);assert.equal(v.limitKartOsoby.P2,0);assert.equal(v.limitKartOsoby.P1,4);
 assert.throws(()=>makeComparison(l,{receiverIds:['UNKNOWN']}));
});
test('pinned production and candidate independently solve same neutral and historical snapshot; V1 real implementation',()=>{
 const sources=manifest.workers(process.cwd()),b=backup(),l=load(b);
 for(const options of [{},{mode:'history',...approved(b)},{lastRound:true}]){
  const s=makeComparison(l,options),before=JSON.stringify(s);
  const msg={input:s.input,maxStates:2500,waitStreak:s.waitStreak};
  const p=runWorker(sources.production,msg),c=runWorker(sources.candidate,msg);
  assert.equal(p.type,'result',p.error);assert.equal(c.type,'result',c.error);
  const pr=metrics(s,p.result.rows),cr=metrics(s,c.result.rows);assert.equal(rowSignature(pr.rows),rowSignature(cr.rows));assert.equal(compareReports(pr,cr).same,true);assert.equal(JSON.stringify(s),before);
  const v=runWorker(sources.v1,{id:'real-data-v1',wersja:'v1',parametry:eventBaselineParams(s.data,s.input)});assert.equal(v.ok,true,v.error);
  assert.ok(Array.isArray(v.wynik.planoweWymiany));assert.ok(metrics(s,v.wynik.planoweWymiany,true).sends>0);
 }
});
test('illegal row is rejected instead of reported as zero or corrected',()=>{
 const s=makeComparison(load());assert.throws(()=>metrics(s,[{donorId:'P1',receiverId:'P1',deckId:'T1',card:'Karta 1'}]));assert.throws(()=>metrics(s,[{od:'UNKNOWN',do:'TEST 1',talia:'Talia 1',karta:'Karta 1'}],true));
});

test('report comparison surfaces lost tier and differing assignments without claiming optimality',()=>{
 const p={score:{closedByPriority:[{priority:12000,count:1},{priority:4000,count:1}]},rows:[],circles:1,sends:2};
 const c={score:{closedByPriority:[{priority:12000,count:0},{priority:4000,count:2}]},rows:[{donorId:'A',receiverId:'B',deckId:'T',card:'K'}],circles:0,sends:3};
 assert.deepEqual(compareReports(p,c),{same:false,regressions:[{priority:12000,loss:1}],circles:-1,sends:1});
});

test('exact millisecond start hint is not confirmation; conflicting start cannot be inferred',()=>{
 const b=backup(),l=load(b),s=suggestedSeasonStart(l);assert.equal(s%1000,123);
 assert.throws(()=>historyContext(l,{start:s,confirmed:false}));
 assert.equal(historyContext(l,{start:s,confirmed:true}).source.seasonStart,s);
 b.main.eventMembershipV1.approvals[1].seasonStart+=1;assert.equal(suggestedSeasonStart(load(b)),null);
});
