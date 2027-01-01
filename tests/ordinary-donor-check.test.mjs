import test from 'node:test';
import assert from 'node:assert/strict';
import {ordinaryNonSenders,eventNonSenders} from '../src/ordinaryDonorCheck.mjs';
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
test('EVENT counts every card type, but only from decks that are switched on',()=>{
 const other={id:'u',karty:[{nazwa:'e0',typ:'diamentowa'},{nazwa:'e1',typ:'złota'}]};
 const posiadaneEvent={...marks({1:['g0'],2:['d0'],3:['g0','g1','g2','d0','d1']}),'1_u_e0':true,'2_u_e0':true,'3_u_e0':true,'3_u_e1':true};
 const duplikatyEvent={...marks({2:['d0']}),'1_u_e0':true};
 const go=(activeDeckIds,patch={})=>eventNonSenders({members,eventData:{talieEvent:[deck,other],posiadaneEvent:{...posiadaneEvent,...patch},duplikatyEvent},activeDeckIds}).map(r=>[r.name,r.state,r.spare]);
 assert.deepEqual(go(undefined),[['A','unneeded',1]],'C lacks nothing, B sends a diamond');
 assert.deepEqual(go(['t','u'],{'3_u_e0':false}),[['C','none',0]],'A is needed again');
 assert.deepEqual(go(['t'],{'3_u_e0':false}),[['A','none',0]],'the only spare card is in a switched-off deck');
});
