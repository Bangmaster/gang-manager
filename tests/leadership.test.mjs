import test from "node:test";
import assert from "node:assert/strict";
import {buildLeadership,leadershipTrend} from "../src/leadership.mjs";
const roster=[{id:1,nazwa:"ALFA",krag:1},{id:2,nazwa:"BRAVO",krag:1}];
const battle=(i,damage=100)=>({id:"w"+i,data:Date.UTC(2026,11,i+1),nazwa:"Walka",gracze:roster.map(m=>({nazwa:m.nazwa,obrazenia:damage,bylNaWalce:true}))});
const walki=Array.from({length:10},(_,i)=>battle(i,i<5?100:200));
const make=(over={})=>buildLeadership({walki,roster,ready:true,now:Date.UTC(2026,11,20),...over});
test("readiness, ties, equal windows and no mutation",()=>{
 const before=JSON.stringify(walki);
 assert.equal(make({ready:false}).ready,false);
 const r=make();assert.equal(r.players[0].trends[0].change,100);assert.equal(r.players[0].trends[1].change,null);
 assert.equal(r.awards.filter(a=>a.id==="record").length,2);
 assert.equal(r.awards.filter(a=>a.id==="streak").length,2);
 assert.equal(JSON.stringify(walki),before);
});
test("invalid damage is not a recorded zero; explicit conflicts block awards",()=>{
 const bad=structuredClone(walki);bad[0].gracze[0].obrazeniaNiepewne=true;
 const r=make({walki:bad});assert.equal(r.players[0].points.length,9);assert.equal(r.players[0].invalid,1);
 assert.ok(!r.awards.some(a=>a.memberId===1));
 assert.equal(leadershipTrend(Array.from({length:10},()=>({damage:0})),5).change,null);
});
test("duplicates and conflicting battle ids cannot inflate awards",()=>{
 assert.equal(make({walki:[...walki,walki[0]]}).players[0].points.length,10);
 assert.equal(make({walki:[...walki,{...walki[0],gracze:[]}]}).awards.length,0);
});
test("missing and excused rows break streak but do not count as absent",()=>{
 const rows=structuredClone(walki);rows[4].gracze.shift();rows[7].gracze[0].bylNaWalce="U";
 const r=make({walki:rows}).players[0];assert.equal(r.known,8);assert.equal(r.present,8);assert.equal(r.best,4);
});
test("no fuzzy attribution or known mismatched ID",()=>{
 const rows=structuredClone(walki);rows[0].gracze[0].nazwa="alfa";rows[1].gracze[0].memberId=99;
 assert.equal(make({walki:rows}).players[0].points.length,8);
 assert.equal(make({roster:[...roster,{id:3,nazwa:"alfa"}]}).players.some(p=>p.name==="ALFA"),false);
});
test("archives show recorded nick but never award a current member; overlapping IDs excluded",()=>{
 const old={data:Date.UTC(2026,10,30),sezon:"Listopad",walki:walki.map((w,i)=>({...w,id:"old"+i,data:Date.UTC(2026,10,i+1)}))};
 const r=make({archive:[old]});assert.equal(r.seasons.length,1);assert.ok(r.seasons[0].awards.every(a=>a.memberId===null));
 assert.equal(make({archive:[{...old,walki}]}).seasons.length,0);
 assert.equal(make({archive:[old,{...old,data:Date.UTC(2026,10,29)}]}).seasons.length,0);
});
test("collection award uses main circles and nearest deck; malformed collection withheld",()=>{
 const talie=[{id:"d",nazwa:"Deck",karty:[{nazwa:"X"},{nazwa:"Y"}],nagroda_amunicja:10}];
 const r=make({talie,posiadane:{"1_d_X":true}});
 assert.equal(r.awards.find(a=>a.id==="collector").memberId,1);
 assert.equal(r.collections.nearest[0].nearest.missing,1);
 assert.equal(make({talie,posiadane:{"1_d_X":"true"}}).collections,null);
});

test("future battle is withheld from rankings",()=>{
 assert.equal(make({walki:[...walki,{...battle(0),id:"future",data:Date.UTC(2027,0,1)}]}).awards.length,0);
});
