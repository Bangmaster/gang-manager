import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {buildWarStatistics,resolveWarStatistics} from "../src/warStatistics.mjs";
import {buildLevelSeason,levelStatsFor} from "../src/levelProgress.mjs";
const code=await readFile(new URL("../src/walkiSeason.js",import.meta.url),"utf8");
const {uporzadkujWalki,statystykiWarRoom,pozycjeWspolnychWalk}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
const rows=[{id:"b",data:"2026-12-02",wygrana:null,wazna:true,gracze:[{nazwa:"A",obrazenia:10,bylNaWalce:"U"},{nazwa:"A",obrazenia:3},{nazwa:"B",obrazenia:0}]},{id:"a",data:"2026-12-01",wygrana:true,gracze:[{nazwa:"A",obrazenia:20,bylNaWalce:true}]},{id:"c",data:"2026-12-03",wygrana:false,wazna:true,gracze:[{nazwa:"A",obrazenia:30,bylNaWalce:false}]}];
test("Chronological order, de-duplication, no mutation",()=>{const before=JSON.stringify(rows);const result=uporzadkujWalki(rows);assert.deepEqual(result.map(w=>w.id),["a","b","c"]);assert.equal(result[1].gracze.length,2);assert.equal(JSON.stringify(rows),before)});
test("Unknown result excluded, priority attendance and ranking entries independent",()=>{const s=statystykiWarRoom(rows,[{nazwa:"A"},{nazwa:"B"}]);assert.equal(s.obrazenia,60);assert.equal(s.skutecznosc,50);assert.equal(s.nieznane,1);assert.deepEqual(s.priorytet,[{nazwa:"A",obrazenia:40,wpisy:2,byl:0,nieByl:1,usp:1,brak:0},{nazwa:"B",obrazenia:0,wpisy:1,byl:0,nieByl:0,usp:0,brak:2}]);});
test("Empty season and unknown outcomes have no percentage",()=>{assert.equal(statystykiWarRoom([]).skutecznosc,null);assert.equal(statystykiWarRoom([rows[0]]).skutecznosc,null);});
test("Actual rank changes use the player's recorded battle ranks",()=>{assert.equal(pozycjeWspolnychWalk({historiaPozyc:[{walkaId:"a",pozycja:4},{walkaId:"b",pozycja:1}]}),3);assert.equal(pozycjeWspolnychWalk({historiaPozyc:[{walkaId:"a",pozycja:4}]}),null);});

test("Season aggregate uses actual chronological levels and record holder",async()=>{
 const source=await readFile(new URL("../src/WalkiView.js",import.meta.url),"utf8");
 const quality=await readFile(new URL("../src/walkiQuality.js",import.meta.url),"utf8");
 const qualityModule=await import("data:text/javascript;base64,"+Buffer.from(quality).toString("base64"));
 const start=source.indexOf("function obliczPodsumowanieSezonu("),end=source.indexOf("function GraczRaport(",start);
 assert.ok(start>=0&&end>start);
 const summary=new Function("uporzadkujWalki","frekwencjaDane","resolveWarStatistics",source.slice(start,end)+";return obliczPodsumowanieSezonu;")(uporzadkujWalki,qualityModule.frekwencjaDane,resolveWarStatistics);
 const player=(nazwa,obrazenia,poziom)=>({nazwa,obrazenia,poziom,tarcze:0});
 const rows=[{id:"2",data:"2026-12-02",gracze:[player("Leader",800000,102),player("Record",1000000,201)]},{id:"1",data:"2026-12-01",gracze:[player("Leader",800000,100)]}];
 const s=summary(rows,null,{now:Date.parse("2026-12-27T20:00Z")});
 assert.equal(s.wszyscy[0].nazwa,"Leader");
 assert.deepEqual(s.wszyscy[0].historiaPoziomow.map(x=>x.poziom),[100,102]);
 assert.match(s.ciekawostki.find(x=>x.tytul==="Absolutny psychopata walki").opis,/Record/);
});

test("Premium formatting, comparison and unknown values",async()=>{
 const {formatWarDamage,compareWarSeasons,smartWarRanking,warCommandCenter,recentWarTrend,archiveChronology}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
 assert.equal(formatWarDamage(3801220000),"3,80 mld");assert.equal(formatWarDamage(null),"—");
 const comparison=compareWarSeasons(rows,[rows[1]]);assert.equal(comparison.average,0);assert.equal(comparison.wins,-50);assert.equal(comparison.attendance,-50);
 assert.equal(compareWarSeasons([],rows).damage,null);
 assert.deepEqual(archiveChronology([{data:1},{data:2}]).map(x=>x.data),[2,1]);
 const players=[{nazwa:"A",obrazeniaLacznie:60,uczestnictwa:3,obecnosciLacznie:1,nieobecnosciLacznie:1,tarczeLacznie:0},{nazwa:"B",obrazeniaLacznie:40,uczestnictwa:1,tarczeLacznie:2},{nazwa:"C",obrazeniaLacznie:40,uczestnictwa:1,tarczeLacznie:0}];
 assert.deepEqual(smartWarRanking(players,"average").map(x=>[x.g.nazwa,x.rank]),[["B",1],["C",1],["A",3]]);
 assert.deepEqual(smartWarRanking(players,"attendance").map(x=>x.value),[50,null,null]);
 assert.deepEqual(smartWarRanking(players,"priority",[{nazwa:"B",wpisy:1,obrazenia:0}]).map(x=>x.value),[0,null,null]);
 const command=warCommandCenter(players,[{nazwa:"A"},{nazwa:"B"},{nazwa:"New"}],rows);
 assert.deepEqual(command.absences,[{nazwa:"A",value:1}]);
 assert.ok(command.missing.some(x=>x.nazwa==="New"&&x.noEntries));assert.ok(!command.absences.some(x=>x.nazwa==="B"));
 assert.equal(recentWarTrend({historiaObr:Array.from({length:6},(_,i)=>({data:i,obr:i<3?10:20}))}),100);
});

test("Twenty unique badges and data-driven awards; no award from missing data",async()=>{
 const source=await readFile(new URL("../src/walkiSeasonBadges.js",import.meta.url),"utf8");
 const {WAR_BADGES}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
 const {premiumWarAwards}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
 assert.equal(Object.keys(WAR_BADGES).length,20);assert.equal(new Set(Object.values(WAR_BADGES).map(x=>x[2])).size,20);
 const a={nazwa:"A",uczestnictwa:3,obrazeniaLacznie:60,obecnosciLacznie:2,levelStats:{delta:3,verified:true},historiaPoziomow:[{poziom:100},{poziom:103}],historiaPozyc:[{pozycja:1},{pozycja:2},{pozycja:1}]};
 const b={nazwa:"B",uczestnictwa:1,obrazeniaLacznie:1000,historiaPoziomow:[]};
 const awards=premiumWarAwards([a,b],{walki:3,wazne:[{},{}],priorytet:[{nazwa:"A",obrazenia:25,byl:2}]});
 assert.ok(awards.some(x=>x.tytul==="Gwardia FAMILY"&&x.nazwa==="A"));
 assert.ok(awards.some(x=>x.tytul==="Snajper sezonu"&&x.nazwa==="A"));
 assert.ok(awards.every(x=>WAR_BADGES[x.tytul]));
 assert.equal(premiumWarAwards([b],{walki:1,wazne:[],priorytet:[]}).length,0);
});
