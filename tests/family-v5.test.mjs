import test from "node:test";
import assert from "node:assert/strict";
import {buildFamilyV5,weekKey,LEGACY_FAMILIES} from "../src/familyV5.mjs";
const now=Date.UTC(2026,11,20,20),roster=[{id:"a",nazwa:"ALFA",krag:2},{id:"b",nazwa:"BRAVO",krag:1}];
const battle=(i,damage=i<5?1e6:2e6)=>({id:"w"+i,data:Date.UTC(2026,11,i+10,12),nazwa:"Walka",wygrana:true,wazna:true,gracze:roster.map(m=>({nazwa:m.nazwa,obrazenia:damage,bylNaWalce:true}))});
const walki=Array.from({length:10},(_,i)=>battle(i));
const talie=[{id:"d",nazwa:"Demo",karty:[{nazwa:"X"},{nazwa:"Y"}]}],posiadane={"a_d_X":true,"a_d_Y":true};
const make=(over={})=>buildFamilyV5({ready:true,now,roster,walki,talie,posiadane,archive:[],...over});
const award=(r,id,tier=0,member="a")=>r.players.find(p=>p.id===member).awards.find(a=>a.id===id&&a.tier===tier);
const trophy=(r,id)=>r.trophies.find(t=>t.id===id);
test("V5 all 40 unique tiers, inclusive thresholds, real metrics and immutable inputs",()=>{
 const before=JSON.stringify({walki,roster,talie,posiadane});const r=make();
 assert.equal(LEGACY_FAMILIES.length,10);
 assert.equal(new Set(r.players[0].awards.map(a=>a.id+":"+a.tier)).size,40);
 for(const id of ["war","streak","damage","record","wins","priority","circles","trend"])assert.equal(award(r,id).earned,true,id);
 assert.equal(award(r,"war",1).earned,false);
 assert.equal(award(r,"damage").value,15e6);assert.equal(award(r,"trend").value,100);assert.equal(award(r,"circles").value,1);assert.equal(award(r,"cards").value,4);assert.equal(award(r,"decks").value,1);
 assert.equal(JSON.stringify({walki,roster,talie,posiadane}),before);
});
test("V5 unknown/readiness, no zero from missing data or future observations",()=>{
 assert.equal(make({ready:false}).ready,false);
 const r=make({walki:[],talie:null,posiadane:null});assert.ok(r.players.every(p=>p.awards.every(a=>a.value===null&&!a.earned)));
 assert.equal(r.issues.length,0);assert.ok(r.trophies.every(t=>t.value===null));
 assert.equal(award(make({walki:[...walki,{...battle(0),id:"future",data:now+1}]}),"war").value,null);
});
test("V5 deduplication, conflicts, uncertain DMG and mismatched identity",()=>{
 assert.equal(award(make({walki:[...walki,walki[0]]}),"war").value,10);
 assert.equal(award(make({walki:[...walki,{...walki[0],gracze:[]}]}),"war").value,null);
 const bad=structuredClone(walki);bad[0].gracze[0].obrazeniaNiepewne=true;
 assert.equal(award(make({walki:bad}),"damage").value,null);
 bad[0].gracze[0].memberId="wrong";assert.equal(award(make({walki:bad}),"war").value,null);
 assert.equal(make({roster:[...roster,{id:"c",nazwa:"alfa"}]}).players.some(p=>p.id==="a"),false);
});
test("V5 missing attendance, excused, unknown outcome and priority do not become false facts",()=>{
 const rows=structuredClone(walki);rows[4].gracze.shift();rows[7].gracze[0].bylNaWalce="U";
 assert.equal(award(make({walki:rows}),"war").value,8);assert.equal(award(make({walki:rows}),"streak").value,4);
 for(const w of rows){delete w.wygrana;delete w.wazna;}
 const r=make({walki:rows});assert.equal(award(r,"wins").value,null);assert.equal(award(r,"priority").value,null);assert.equal(trophy(r,"wins").value,null);
});
test("V5 six team records, no cross-season personal awards, historic ties and overlaps",()=>{
 const old={data:Date.UTC(2026,10,30),sezon:"Listopad",walki:walki.map((w,i)=>({...w,id:"old"+i,data:Date.UTC(2026,10,i+1)}))};
 const r=make({archive:[old]});assert.equal(r.trophies.length,6);assert.equal(trophy(r,"wins").value,10);assert.equal(trophy(r,"wins").seasons.length,2);
 assert.equal(trophy(r,"damage").value,4e6);assert.equal(trophy(r,"cards").value,4);
 assert.equal(award(r,"war").value,10);assert.ok(r.issues.some(i=>i.season==="Listopad"));
 assert.equal(trophy(make({archive:[{...old,walki}]}),"wins").seasons.length,1);
 assert.equal(trophy(make({archive:[old,{...old,data:Date.UTC(2026,10,29)}]}),"wins").seasons.length,1);
});
test("V5 battle totals exclude unreadable and activity only cases; unknown breaks streak",()=>{
 const rows=structuredClone(walki);rows[5].wygrana=undefined;rows[9].gracze[0].tylkoAktywnosc=true;
 const r=make({walki:rows});assert.equal(trophy(r,"streak").value,5);assert.equal(trophy(r,"wins").value,9);
 assert.equal(trophy(make({walki:[rows[9]]}),"damage").value,null);
});
test("V5 Poland week boundaries, seasonal issues scoped, sample and tie handling",()=>{
 assert.equal(weekKey(Date.UTC(2026,11,13,22,59)),"2026-12-07");
 assert.equal(weekKey(Date.UTC(2026,11,13,23,0)),"2026-12-14");
 assert.equal(weekKey(Date.UTC(2026,6,5,22,0)),"2026-07-06");
 const r=make();assert.equal(r.issues.length,2);assert.equal(r.issues[0].start,"2026-12-14");
 assert.equal(r.issues[0].ongoing,true);assert.equal(r.issues[0].metrics.wins,6);
 assert.deepEqual(r.issues[0].hero.names,["ALFA","BRAVO"]);assert.equal(r.issues[0].progress,null);
 assert.equal(r.issues[1].metrics.wins,4);
});
test("V5 malformed collection withheld without suppressing war awards",()=>{
 const r=make({posiadane:{"a_d_X":"true"}});assert.equal(award(r,"cards").value,null);assert.equal(trophy(r,"cards").value,null);assert.equal(award(r,"war").earned,true);
});
