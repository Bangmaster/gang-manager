import test from "node:test";
import assert from "node:assert/strict";
import {buildFamilyV5,weekKey,LEGACY_FAMILIES} from "../src/familyV5.mjs";
import {buildWarStatistics} from "../src/warStatistics.mjs";
import {buildRecords} from "../src/familyRecords.mjs";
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
 for(const id of ["war","streak","wins","podium","trend"])assert.equal(award(r,id).earned,true,id);
 for(const id of ["damage","record","circles"])assert.equal(award(r,id).earned,false,id);
 const big=make({walki:walki.map(w=>({...w,gracze:w.gracze.map(g=>({...g,obrazenia:g.obrazenia*10}))}))});
 assert.equal(award(big,"damage",1).value,150e6);assert.equal(award(big,"damage",1).earned,true);assert.equal(award(big,"damage",2).earned,false);assert.equal(award(big,"record").earned,true);
 assert.equal(award(r,"war",1).earned,false);
 assert.equal(award(r,"damage").value,15e6);assert.equal(award(r,"trend").value,100);assert.equal(award(r,"circles").value,1);assert.equal(award(r,"cards").value,4);assert.equal(award(r,"decks").value,1);
 assert.equal(JSON.stringify({walki,roster,talie,posiadane}),before);
});
test("V5 unknown/readiness, no zero from missing data or future observations",()=>{
 assert.equal(make({ready:false}).ready,false);
 const r=make({walki:[],talie:null,posiadane:null});assert.ok(r.players.every(p=>p.awards.every(a=>a.value===null&&!a.earned)));
 assert.equal(r.issues.length,0);assert.ok(r.trophies.every(t=>t.value===null));
 const future=make({walki:[...walki,{...battle(0),id:"future",data:now+1}]});assert.equal(award(future,"war").value,10);assert.equal(award(future,"streak").value,10);
});
test("V5 deduplication, conflicts, uncertain DMG and mismatched identity",()=>{
 assert.equal(award(make({walki:[...walki,walki[0]]}),"war").value,10);
 const conflict=make({walki:[...walki,{...walki[0],gracze:[]}]});assert.equal(award(conflict,"war").value,9);assert.equal(award(conflict,"streak").value,9);
 const bad=structuredClone(walki);bad[0].gracze[0].obrazeniaNiepewne=true;
 assert.equal(award(make({walki:bad}),"damage").value,15e6);assert.equal(award(make({walki:bad}),"war").value,10);
 // Same attribution as the WALKI ranking: the recorded nick decides.
 bad[0].gracze[0].memberId="wrong";assert.equal(award(make({walki:bad}),"war").value,10);
 assert.equal(make({roster:[...roster,{id:"c",nazwa:"alfa"}]}).players.some(p=>p.id==="a"),false);
});
test("V5 missing attendance, excused, and unknown outcome do not become false facts",()=>{
 const rows=structuredClone(walki);rows[4].gracze.shift();rows[7].gracze[0].bylNaWalce="U";
 assert.equal(award(make({walki:rows}),"war").value,8);assert.equal(award(make({walki:rows}),"streak").value,4);
 for(const w of rows){delete w.wygrana;delete w.wazna;}
 const r=make({walki:rows});assert.equal(award(r,"wins").value,null);assert.equal(trophy(r,"wins").value,null);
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

test("V5 mixed production-shaped week preserves attendance and documented partial DMG",()=>{
 const roster3=[...roster,{id:"c",nazwa:"CHARLIE"}];
 const rows=Array.from({length:7},(_,i)=>({...battle(i,1e6),data:Date.UTC(2026,11,14+i,12),wygrana:i===6?undefined:true,gracze:[
  {nazwa:"ALFA",obrazenia:1e6,bylNaWalce:true,...(i===0?{obrazeniaNiepewne:true}:{})},
  {nazwa:"BRAVO",obrazenia:2e6,bylNaWalce:true},
  {nazwa:"CHARLIE",obrazenia:0,bylNaWalce:true,tylkoAktywnosc:true}
 ]}));
 const r=make({roster:roster3,walki:rows}),m=r.issues[0].metrics;
 assert.equal(award(r,"war").value,7);assert.equal(award(r,"damage").value,7e6);
 assert.equal(award(r,"war",0,"c").value,7);assert.equal(award(r,"damage",0,"c").value,null);
 assert.deepEqual([m.battles,m.wins,m.losses,m.unknown],[7,6,0,1]);
 assert.deepEqual([m.damageTotal,m.damageRows,m.observations,m.damageBattles,m.completeDamageBattles,m.damage,m.recordPartial],[21e6,14,21,7,0,3e6,true]);
 assert.deepEqual(r.issues[0].hero.names,["BRAVO"]);assert.equal(r.issues[0].comparable,false);
 assert.equal(trophy(r,"damage").value,null);
});
test("V5 OCR overlaps separate ranking confidence from attendance confidence",()=>{
 const rows=structuredClone(walki);
 Object.assign(rows[0].gracze[0],{duplikatOdczytu:true,konfliktOdczytu:false});
 Object.assign(rows[1].gracze[0],{duplikatOdczytu:true,konfliktOdczytu:true});
 Object.assign(rows[2].gracze[0],{duplikatOdczytu:true});
 Object.assign(rows[3].gracze[0],{konfliktAktywnosci:true});
 const r=make({walki:rows});
 assert.equal(award(r,"damage").value,15e6);assert.equal(award(r,"war").value,10);
 assert.equal(award(r,"streak").value,10);
 assert.equal(r.issues[1].metrics.damageRows,8);
});
test("V5 conflicting identities and malformed duplicates cannot inflate totals or attendance",()=>{
 const rows=structuredClone(walki);
 Object.assign(rows[0].gracze[0],{memberId:"a"});Object.assign(rows[0].gracze[1],{memberId:"a"});
 Object.assign(rows[1].gracze[0],{memberId:"a",identityManualMemberId:"b"});
 rows.push({...rows[2],data:now+1});
 const r=make({walki:rows});
 // Badges follow WALKI: the future-dated copy is ignored and the original battle still counts once.
 assert.equal(award(r,"war").value,10);assert.equal(award(r,"war",0,"b").value,10);
 assert.equal(award(r,"damage").value,15e6);assert.equal(award(r,"streak").value,10);
 assert.equal(r.issues[1].metrics.damageRows,8);
 assert.ok(r.issues[1].sourceInvalid>0);
});
test("V5 zero DMG is known, activity-only placeholders are not",()=>{
 const zero=battle(0,0),missing={...battle(1,0),gracze:roster.map(m=>({nazwa:m.nazwa,obrazenia:0,bylNaWalce:true,tylkoAktywnosc:true}))};
 const a=make({walki:[zero,missing]}),b=make({walki:[missing]});
 assert.equal(award(a,"damage").value,0);assert.equal(a.issues[0].metrics.damageTotal,0);
 assert.equal(a.issues[0].metrics.damage,0);assert.equal(a.issues[0].metrics.recordPartial,false);
 assert.equal(a.issues[0].metrics.completeDamageBattles,1);assert.equal(award(b,"damage").value,null);assert.equal(b.issues[0].metrics.damageTotal,null);
});
test("V5 weekly progress compares five valid entries to five earlier in the same season",()=>{
 const rows=Array.from({length:11},(_,i)=>({...battle(i,i<5?1e6:2e6),data:Date.UTC(2026,11,i+9,12)}));
 // 9–13 Dec: five earlier entries; 14–19 Dec: six current entries.
 rows[5].gracze[0].obrazeniaNiepewne=true;
 rows[6].gracze[1].tylkoAktywnosc=true;
 const issue=make({walki:rows}).issues[0];
 assert.deepEqual(issue.progress,{names:["ALFA","BRAVO"],value:100});assert.equal(issue.comparable,true);
 const noGrowth=rows.map(w=>({...w,gracze:w.gracze.map(g=>({...g,obrazenia:1e6}))}));
 assert.equal(make({walki:noGrowth}).issues[0].progress,null);assert.equal(make({walki:noGrowth}).issues[0].comparable,true);
 const zeroBase=rows.map((w,i)=>({...w,gracze:w.gracze.map(g=>({...g,obrazenia:i<5?0:g.obrazenia}))}));
 assert.equal(make({walki:zeroBase}).issues[0].comparable,false);
 const archive=[{data:Date.UTC(2026,11,13,20),sezon:"Poprzedni",walki:rows.slice(0,5)}];
 assert.equal(make({walki:rows.slice(5),archive}).issues[0].comparable,false);
});
test("V5 archive week uses recorded nicks and never touches current badges",()=>{
 const archived=walki.map((w,i)=>({...w,id:"hist"+i,data:Date.UTC(2026,10,9+i,12),gracze:w.gracze.map(g=>({...g,memberId:g.nazwa==="ALFA"?(i<5?"old-a":"other-a"):"old-b"}))}));
 const r=make({archive:[{data:Date.UTC(2026,10,30),sezon:"Stary",walki:archived}]});
 const issue=r.issues.find(i=>i.season==="Stary"&&i.start==="2026-11-16");
 assert.deepEqual(issue.hero.names,["ALFA","BRAVO"]);assert.equal(issue.metrics.damageRows,6);
 assert.equal(award(r,"war").value,10);
});
test("V5 badges, Records and WALKI show the same player totals",()=>{
 const rows=structuredClone(walki);Object.assign(rows[1].gracze[0],{duplikatOdczytu:true,konfliktOdczytu:true});rows[2].gracze[1].sugestiaNicku="X";rows[3].gracze[0].bylNaWalce=false;
 const r=make({walki:rows}),stats=buildWarStatistics({walki:rows,roster,now}),records=buildRecords({ready:true,now,roster,walki:rows,archive:[],talie,posiadane});
 for(const p of r.players){
  const g=stats.byName.get(p.name),of=id=>p.awards.find(a=>a.id===id).value,rec=id=>records.players.find(x=>x.id===id).rows.find(x=>x.name===p.name).value;
  assert.equal(of("damage"),g.damageTotal);assert.equal(of("damage"),rec("don"));assert.equal(of("record"),rec("record"));assert.equal(of("war"),rec("presence"));assert.equal(of("streak"),rec("streak"));assert.equal(of("wins"),rec("wins"));
 }
});
test("V5 Elita counts TOP 3 places: ties share, fourth place and zero damage earn nothing",()=>{
 const four=["A","B","C","D"].map((nazwa,i)=>({id:i,nazwa,krag:1}));
 const war=(i,scores)=>({id:"p"+i,data:Date.UTC(2026,11,i+10,12),wygrana:true,gracze:scores.map((obrazenia,k)=>({nazwa:four[k].nazwa,obrazenia,bylNaWalce:true}))});
 const rows=[war(0,[400,300,200,100]),war(1,[400,300,300,300]),war(2,[5,0,0,null]),war(3,[1,2,3,4])];
 const r=buildFamilyV5({ready:true,now,roster:four,walki:rows,talie:null,posiadane:null,archive:[]}),records=buildRecords({ready:true,now,roster:four,walki:rows,archive:[],talie:null,posiadane:null});
 assert.deepEqual(r.players.map(p=>[p.name,p.awards.find(a=>a.id==="podium").value]),[["A",3],["B",3],["C",3],["D",2]]);
 assert.deepEqual(records.players.find(x=>x.id==="podium").rows.map(x=>[x.name,x.value]),[["A",3],["B",3],["C",3],["D",2]]);
});
test("V5 weekly totals equal Records weeks and WALKI sums, archives included",()=>{
 const rows=structuredClone(walki);Object.assign(rows[1].gracze[0],{duplikatOdczytu:true,konfliktOdczytu:true});rows[2].gracze[1].sugestiaNicku="X";rows[3].gracze[0].obrazenia=null;
 const old=walki.map((w,i)=>({...w,id:"old"+i,data:i===4?"zła":Date.UTC(2026,10,i+3,12)})),archive=[{data:Date.UTC(2026,10,30),sezon:"Listopad",walki:old}];
 const r=make({walki:rows,archive}),records=buildRecords({ready:true,now,roster,walki:rows,archive,talie,posiadane});
 const weekly=r.issues.map(i=>i.metrics.damageTotal).sort((a,b)=>b-a);
 assert.deepEqual(weekly,records.gang.find(x=>x.id==="weeks").rows.map(x=>x.value));
 assert.equal(r.issues.filter(i=>i.season==="Bieżący sezon").reduce((n,i)=>n+i.metrics.damageTotal,0),buildWarStatistics({walki:rows,roster,now}).wszyscy.reduce((n,g)=>n+g.damageTotal,0));
 // One unreadable archived battle no longer hides that whole season.
 assert.ok(r.issues.some(i=>i.season==="Listopad"&&i.sourceInvalid===1));
});
