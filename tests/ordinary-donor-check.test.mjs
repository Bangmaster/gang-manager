import test from 'node:test';
import assert from 'node:assert/strict';
import {ordinaryNonSenders} from '../src/ordinaryDonorCheck.mjs';
const deck={id:'t',karty:[{nazwa:'g0',typ:'złota'},{nazwa:'g1',typ:'złota'},{nazwa:'g2',typ:'złota'},{nazwa:'d0',typ:'diamentowa'},{nazwa:'d1',typ:'diamentowa'}]};
const members=['A','B','C'].map((nazwa,i)=>({id:i+1,nazwa}));
const marks=o=>Object.fromEntries(Object.entries(o).flatMap(([id,cards])=>cards.map(c=>[`${id}_t_${c}`,true])));
const run=(own,dup,kind='złote',policy)=>ordinaryNonSenders({input:{allDecks:[deck],allMembers:members,params:{posiadane:marks(own),duplikaty:marks(dup)},policy},kind}).map(r=>[r.name,r.state,r.spare]);
test('no spare card and unneeded spare cards are told apart',()=>{
 // g0: everybody has it. g1: C lacks it.
 assert.deepEqual(run({1:['g0'],2:['g0'],3:['g0','g2']},{2:['g0']}),[['A','none',0],['C','none',0],['B','unneeded',1]]);
 assert.deepEqual(run({1:['g0','g1'],2:['g0'],3:['g0']},{1:['g0','g1'],2:['g0']}),[['C','none',0],['B','unneeded',1]]);
});
test('only cards of the chosen kind count',()=>{
 const own={1:['g0','d0'],2:['g1'],3:['g2']},dup={1:['d0'],2:['g1'],3:['g2']};
 assert.deepEqual(run(own,dup),[['A','none',0]]);
 assert.deepEqual(run(own,dup,'diamentowe'),[['B','none',0],['C','none',0]]);
 assert.deepEqual(run(own,dup,'event'),[]);
});
test('a member who lacks nothing of this kind is not listed',()=>{
 assert.deepEqual(run({1:['g0','g1','g2'],2:['g0'],3:['g1']},{2:['g0'],3:['g1']}),[]);
});
test('a new member without any marked card is listed; excluded receivers do not change others',()=>{
 const own={1:['g0','g1'],2:['g0','g1']},dup={1:['g0'],2:['g1']};
 assert.deepEqual(run(own,dup),[['C','none',0]]);
 assert.deepEqual(run(own,dup,'złote',{receiverIds:['1','2'],donorIds:['1','2','3']}),[['C','none',0]]);
});
