import test from 'node:test';
import assert from 'node:assert/strict';
import {demoFixture} from '../src/eventV4Demo.mjs';
import {prepareEventPreview} from '../src/eventV4PreviewInput.mjs';
import {solveEventV4} from '../src/eventV4Priority.mjs';
import {eventReport,ordinaryReport,eventBaselineParams,baselineRows} from '../src/exchangeSummary.mjs';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const fixture=()=>{const d=demoFixture();return {d,input:prepareEventPreview(d).input};};
test('shared EVENT report agrees with validated score, immutable snapshot and four-card exception',()=>{
 const {d,input}=fixture(),before=JSON.stringify(d),r=solveEventV4(input),s=eventReport(d,input,r.rows);
 assert.equal(s.circles,r.score.circles);assert.equal(s.closures.length,r.score.closures.length);assert.equal(s.sends,r.rows.length);assert.equal(s.knownAmmo,null);assert.equal(s.maxReceived,4);assert.ok(s.players.find(p=>p.id==='P1').exception);assert.equal(JSON.stringify(d),before);
 for(const p of s.players)for(const g of p.groups){assert.equal(g.after-g.before,g.cards.length);assert.equal(g.complete,g.after===g.total);}
});
test('real legacy V1 runs on mapped snapshot and respects explicit filters; validate result without repair',()=>{
 const {d,input}=fixture(),restricted={...input,receiverIds:['P2','P3'],donorIds:['P1'],activeDeckIds:['T1'],receiveLimits:{P2:0,P3:1}};
 const params=eventBaselineParams(d,restricted);assert.equal(params.limitKartOsoby.P2,0);assert.equal(params.limitKartOsoby.P3,1);assert.equal(params.talie.length,1);assert.equal(params.wszyscyCzlonkowie.length,1);
 const context=vm.createContext({});vm.runInContext(readFileSync(new URL('../public/algorytmy.js',import.meta.url),'utf8')+'\nthis.run=generujAlgorytm;',context);
 const raw=context.run(params).planoweWymiany;const rows=baselineRows(d,restricted,raw);
 assert.equal(rows.length,1);assert.equal(rows[0].receiverId,'P3');assert.throws(()=>baselineRows(d,restricted,[{od:'TEST 1',do:'TEST 2',talia:'Talia 1',karta:'Karta 5'}]));
});
test('ordinary summary counts multi-card closure once, shows thresholds and preserves unknown K6 reward',()=>{
 const talie=Array.from({length:15},(_,i)=>({id:'T'+i,nazwa:'Talia '+i,karty:Array.from({length:9},(_,j)=>({nazwa:'K'+j,typ:'diamentowa'})),nagroda_amunicja:1000}));
 const allMembers=[{id:'P1',nazwa:'A',krag:6},{id:'P2',nazwa:'B'},{id:'P3',nazwa:'C'}],posiadane={},duplikaty={};
 for(let i=0;i<7;i++)posiadane['P1_T0_K'+i]=true;
 for(const [p,c] of [['P2','K7'],['P3','K8']]){posiadane[p+'_T0_'+c]=true;duplikaty[p+'_T0_'+c]=true;}
 const rows=[{od:'B',do:'A',talia:'Talia 0',karta:'K7'},{od:'C',do:'A',talia:'Talia 0',karta:'K8'}];
 const r=ordinaryReport({allMembers,allDecks:talie,params:{posiadane,duplikaty,typWymiany:'diamentowe'}},rows);
 assert.equal(r.closures.length,1);assert.equal(r.closures[0].ammo,null);assert.equal(r.unknownAmmo,true);assert.equal(r.players[0].groups[0].before,7);assert.equal(r.players[0].groups[0].after,9);
});
