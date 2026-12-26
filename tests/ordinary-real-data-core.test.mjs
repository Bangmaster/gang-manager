import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import manifest from '../scripts/family-tester-config.cjs';
import {loadBackup,inputFor,commonReport,differences,validateTradeoff} from './ordinary-real-data-core.mjs';
import {syntheticBackup} from './ordinary-real-data-fixture.mjs';
const execute=(code,message)=>{
 const responses=[],context=vm.createContext({console,performance,self:{postMessage:x=>responses.push(x)}});
 vm.runInContext(code,context);context.self.onmessage({data:structuredClone(message)});return structuredClone(responses.at(-1));
};
test('ordinary backup uses only main schema and drops unrelated data',()=>{
 const b=syntheticBackup();b.chat={secret:'ignored'};b.main.extra={secret:'ignored'};const r=loadBackup(b);
 assert.equal(r.data.talie.length,15);assert.equal(r.data.talie[0].karty.length,9);assert.equal(r.data.czlonkowie.length,8);assert.equal('extra' in r.data,false);
 assert.deepEqual(loadBackup({dane:b.main}).data,r.data);
});
test('rejects wrong EVENT schema, ambiguous source, duplicate member and invalid status',()=>{
 for(const bad of [{event:syntheticBackup().main},{main:syntheticBackup().main,dane:syntheticBackup().main},{}])assert.throws(()=>loadBackup(bad));
 let b=syntheticBackup();b.main.czlonkowie.push(b.main.czlonkowie[0]);assert.throws(()=>loadBackup(b));
 b=syntheticBackup();b.main.posiadane.D1_T1_K1='yes';assert.throws(()=>loadBackup(b));
 b=syntheticBackup();delete b.main.posiadane.D1_T15_K1;assert.throws(()=>loadBackup(b));
});
test('K6+ unknown reward blocks comparison; explicit zero recognized',()=>{
 const b=syntheticBackup();b.main.czlonkowie.find(x=>x.id==='A').krag=6;let l=loadBackup(b);assert.ok(l.unknown>0);assert.throws(()=>inputFor(l,'złote'));
 for(const t of b.main.talie)t.nagroda_amunicja_k6=0;l=loadBackup(b);assert.equal(l.unknown,0);assert.ok(inputFor(l,'złote'));
});
test('identical filters and manual limits in common input, no history',()=>{
 const l=loadBackup(syntheticBackup()),input=inputFor(l,'diamentowe',{excludedD:['D1'],excludedR:['A'],targets:{B:1}});
 assert.equal(input.strategy,'balanced');assert.equal(input.params.typWymiany,'diamentowe');assert.equal(input.params.limitKartOsoby.B,1);assert.deepEqual(input.streak,{});
 assert.equal(input.policy.receiverIds.includes('A'),false);assert.equal(input.policy.donorIds.includes('D1'),false);
});
test('common comparison recognizes cumulative tier loss, legitimate upgrade, no false equal result',()=>{
 const a={tiers:[{reward:100,count:1}],ammo:100,ammo_decks:100,circles:0,preparedNew:0,sends:1,receivers:1,slots:['a']},b={...a,tiers:[{reward:200,count:1}],ammo:200,ammo_decks:200,slots:['b']};
 assert.deepEqual(differences(a,b).losses,[]);assert.deepEqual(differences(b,a).losses,[200]);assert.equal(differences(a,b).same,false);
});
const workers=manifest.workers(process.cwd());
for(const kind of ['złote','diamentowe'])test(kind+' pinned V1 and two distinct V4 worker versions, same inputs, valid rows',()=>{
 const l=loadBackup(syntheticBackup()),input=inputFor(l,kind),v1=execute(workers.v1,{id:'v1',wersja:'v1',parametry:input.params});
 assert.equal(v1.ok,true);const base=commonReport(input,v1.wynik.planoweWymiany);
 const results=['production','candidate'].map(name=>{const out=execute(workers[name],{id:name,input,legacy:v1.wynik,budgetMs:100});assert.equal(out.type,'done',out.error);assert.deepEqual(commonReport(input,out.result.rows1).slots,base.slots);const report=commonReport(input,out.result.rows4);if(name==='candidate')assert.ok(validateTradeoff(out.result.smartAmmoTradeoff,report));else assert.equal(out.result.smartAmmoTradeoff,undefined);return report;});
 assert.notEqual(workers.production,workers.candidate);assert.ok(results.every(x=>x.valid));assert.ok(results.every(x=>x.sends>0));
 assert.throws(()=>commonReport(input,[{od:'fake',do:'Demo A',talia:'Talia 1',karta:'K1'}]));
});

test('tradeoff validation distinguishes internal baseline from production and rejects forged or over-budget metrics',()=>{
 const report={ammo:29000,ammo_decks:29000,receivers:11};
 const t={baseAmmo:17000,baseDeckAmmo:17000,baseReceivers:13,ammoGain:12000,deckAmmoGain:12000,receiversDelta:-2,receiverLossLimit:2,ammoPerLostReceiver:2000,variants:[{lost:0,ammo:17000,deckAmmo:17000,receivers:13},{lost:2,ammo:29000,deckAmmo:29000,receivers:11}]};
 assert.deepEqual(validateTradeoff(t,report),t);
 for(const bad of [{...t,ammoGain:1},{...t,receiverLossLimit:3},{...t,variants:t.variants.slice(0,1)},{...t,variants:[...t.variants,t.variants[1]]},{...t,baseAmmo:28000,ammoGain:1000},null])assert.throws(()=>validateTradeoff(bad,report));
 assert.throws(()=>validateTradeoff(t,{...report,receivers:10}));
});
