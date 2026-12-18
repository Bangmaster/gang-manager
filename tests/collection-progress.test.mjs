import test from "node:test";
import assert from "node:assert/strict";
import {collectionProgress} from "../src/collectionProgress.mjs";
const deck=(id,count,reward=100)=>({id,nazwa:id,nagroda_amunicja:reward,karty:Array.from({length:count},(_,i)=>({nazwa:"c"+i}))});
const member=(id,krag=1)=>({id,nazwa:id,krag});
const decks=[deck("a",2),deck("b",3,300)];
test("current-circle aggregate and all-circle ranking use dynamic total, preserve ties",()=>{
 const r=collectionProgress(decks,[member("x"),member("y",2),member("z")],{"x_a_c0":true,"x_a_c1":true,"x_b_c0":true,"y_a_c0":true,"z_a_c0":true,"z_a_c1":true,"z_b_c0":true});
 assert.equal(r.total,5);assert.equal(r.owned,7);assert.equal(r.capacity,15);assert.equal(r.pct,47);
 assert.deepEqual(r.stats.map(s=>[s.id,s.kartyLacznie,s.pct,s.zamkniete,s.ammo]),[["y",6,20,0,0],["x",3,60,1,100],["z",3,60,1,100]]);
 assert.equal(r.maxAmmo,400);assert.deepEqual(r.deckStats.map(d=>[d.id,d.zamkniete,d.pct]),[["a",2,67],["b",0,0]]);
});
test("nearest candidates use incomplete nonempty decks and one suggestion per member, maximum three",()=>{
 const r=collectionProgress([...decks,deck("empty",0,99)],[member("a"),member("b"),member("c"),member("d")],{"a_a_c0":true,"b_a_c0":true,"c_a_c0":true,"d_a_c0":true,"d_a_c1":true,"d_b_c0":true,"d_b_c1":true,"d_b_c2":true});
 assert.deepEqual(r.nearest.map(s=>[s.id,s.nearest.deck,s.nearest.missing]),[["a","a",1],["b","a",1],["c","a",1]]);
 assert.equal(r.stats[0].zamkniete,2);assert.equal(r.stats[0].ammo,400);assert.equal(r.deckStats.find(d=>d.id==="empty").pct,null);
});
test("unknown K6 reward is not labeled zero; known explicit zero stays zero",()=>{
 const ds=[deck("a",1),{...deck("b",2),nagroda_amunicja_k6:0},deck("c",2)];
 const r=collectionProgress(ds,[member("u",6)],{"u_a_c0":true,"u_b_c0":true});
 assert.equal(r.stats[0].ammo,0);assert.equal(r.stats[0].ammoIncomplete,true);assert.equal(r.nearest[0].nearest.reward,0);
 const unknown=collectionProgress([deck("a",2)],[member("u",6)],{"u_a_c0":true});
 assert.equal(unknown.nearest[0].nearest.reward,null);
});
test("empty or completed data never fabricates a percentage or nearest reward",()=>{
 assert.equal(collectionProgress(decks,[],{}).pct,null);
 assert.equal(collectionProgress([], [member("x")],{}).pct,null);
 const r=collectionProgress([deck("a",1)],[member("x")],{"x_a_c0":true});
 assert.equal(r.pct,100);assert.equal(r.nearest.length,0);
});
