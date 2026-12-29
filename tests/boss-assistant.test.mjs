import test from "node:test";
import assert from "node:assert/strict";
import {buildBossAssistant} from "../src/bossAssistant.mjs";

const now=Date.parse("2026-12-26T14:00:00Z");
const roster=[{id:"a",nazwa:"ALFA"},{id:"b",nazwa:"BRAVO"},{id:"c",nazwa:"CHARLIE"},{id:"d",nazwa:"DELTA"}];
const row=(nazwa,poziom,extra={})=>({nazwa,poziom,poziomNiepewny:false,obrazenia:100,bylNaWalce:true,...extra});
const battle=(id,data,gracze)=>({id,data,nazwa:id,gracze});
const walki=[
 battle("old","2026-12-20T22:59:00Z",[row("ALFA",100),row("BRAVO",50)]),
 battle("start","2026-12-20T23:00:00Z",[row("ALFA",110),row("BRAVO",80),row("CHARLIE",100)]),
 battle("middle","2026-12-23T12:00:00Z",[row("ALFA",115),row("BRAVO",84),row("CHARLIE",100)]),
 battle("end","2026-12-26T12:00:00Z",[row("ALFA",120),row("BRAVO",90),row("CHARLIE",100),row("DELTA",500)])
];
const build=(over={})=>buildBossAssistant({walki,roster,ready:true,now,...over});
const byName=(r,n)=>r.players.find(p=>p.name===n);

test("Warsaw Monday boundary, season, ex aequo and true zero vs missing",()=>{
 const before=JSON.stringify(walki),r=build();
 assert.deepEqual(r.week.players.map(p=>[p.name,p.delta,p.rank]),[["ALFA",10,1],["BRAVO",10,1],["CHARLIE",0,3],["DELTA",null,null]]);
 assert.equal(r.week.total,20);assert.equal(r.week.comparable,3);
 assert.deepEqual(r.season.players.map(p=>[p.name,p.delta]),[["BRAVO",40],["ALFA",20],["CHARLIE",0],["DELTA",null]]);
 assert.equal(byName(r.week,"ALFA").from,Date.parse("2026-12-20T23:00:00Z"));
 assert.equal(JSON.stringify(walki),before);
 assert.deepEqual(r.week.awards.filter(a=>a.id==="don").map(a=>a.name),["ALFA","BRAVO","CHARLIE"]);
});
test("DST Monday boundary in summer is 22:00 UTC",()=>{
 const w=[battle("s","2026-07-05T21:59Z",[row("ALFA",10)]),battle("m","2026-07-05T22:00Z",[row("ALFA",20)]),battle("e","2026-07-07T10:00Z",[row("ALFA",25)])];
 assert.equal(byName(build({walki:w,now:Date.parse("2026-07-08T12:00Z")}).week,"ALFA").delta,5);
});
test("readiness and empty season distinguish no samples from zero",()=>{
 assert.equal(build({ready:false}).week.ready,false);
 const r=build({walki:[]}).season;assert.equal(r.total,null);assert.equal(r.players.length,4);assert.ok(r.players.every(p=>p.delta===null));assert.equal(r.awards.length,0);
});
test("OCR included as provisional; verified activity preferred; downward corrections remain blocked",()=>{
 const w=[battle("a","2026-12-22",[row("ALFA",100),row("BRAVO",100,{poziomNiepewny:undefined})]),battle("b","2026-12-23",[row("ALFA",118,{poziomNiepewny:true}),row("BRAVO",105,{poziomNiepewny:true})]),battle("c","2026-12-24",[row("ALFA",120,{poziomAkt:125,poziomAktNiepewny:false}),row("BRAVO",110)])];
 const r=build({walki:w}).week;assert.equal(byName(r,"ALFA").delta,25);assert.equal(byName(r,"ALFA").samples,3);assert.equal(byName(r,"ALFA").uncertain,1);assert.equal(byName(r,"BRAVO").delta,10);assert.equal(byName(r,"BRAVO").verified,false);assert.equal(byName(r,"BRAVO").legacy,1);
});
test("downward corrections, same timestamp conflicts and duplicate observations",()=>{
 const w=[battle("a","2026-12-22",[row("ALFA",100),row("BRAVO",100),row("CHARLIE",100)]),battle("b","2026-12-23",[row("ALFA",90),row("BRAVO",110),row("CHARLIE",100)]),battle("c","2026-12-23",[row("BRAVO",111),row("CHARLIE",100)]),battle("d","2026-12-24",[row("ALFA",120),row("BRAVO",120),row("CHARLIE",110)])];
 const r=build({walki:[...w,w[0]]}).week;assert.equal(byName(r,"ALFA").delta,null);assert.match(byName(r,"ALFA").reason,/Spadek/);assert.equal(byName(r,"BRAVO").delta,null);assert.equal(byName(r,"CHARLIE").samples,3);assert.equal(byName(r,"CHARLIE").delta,10);
});
test("duplicate ID with malformed counterpart suppresses rankings",()=>{
 const r=build({walki:[...walki,{id:"start",data:"invalid"}]}).week;assert.equal(r.players.length,0);assert.match(r.reason,/Sprzeczne/);assert.equal(r.awards.length,0);
});
test("known member ID mismatch blocks level growth; awards follow the recorded WALKI nick",()=>{
 const w=[battle("a","2026-12-22",[row("ALFA",100,{memberId:"old"}),row("BRAVO",100)]),battle("b","2026-12-23",[row("ALFA",150,{memberId:"a"}),row("BRAVO",110)]),battle("c","2026-12-24",[row("ALFA",200,{memberId:"a"}),row("BRAVO",120)])];
 const r=build({walki:w}).week;assert.equal(byName(r,"ALFA").delta,null);assert.deepEqual(r.awards.filter(a=>a.id==="don").map(a=>a.name),["ALFA","BRAVO"]);assert.ok(!r.winners.some(p=>p.name==="ALFA"));assert.equal(byName(r,"BRAVO").delta,20);
});
test("conflicting duplicate player rows, roster aliases and explicit ID across names",()=>{
 const w=[battle("a","2026-12-22",[row("ALFA",100,{memberId:"a"}),row("BRAVO",100,{memberId:"a"}),row("CHARLIE",100),row("CHARLIE",120)]),battle("b","2026-12-23",[row("ALFA",120),row("BRAVO",120),row("CHARLIE",130)]),battle("c","2026-12-24",[row("ALFA",140),row("BRAVO",140),row("CHARLIE",140)])];
 const r=build({walki:w}).week;assert.ok(r.players.every(p=>p.delta===null));assert.equal(r.winners.length,0);
 // Recorded damage stays countable, exactly as in the WALKI ranking.
 assert.deepEqual(r.awards.filter(a=>a.id==="don").map(a=>[a.name,a.value]),[["ALFA",300],["BRAVO",300],["CHARLIE",300]]);
 const collision=build({roster:[...roster,{id:"x",nazwa:"ÁLFA"}]}).week;assert.equal(byName(collision,"ALFA").delta,null);
});
test("future battle and invalid time block calculation",()=>{
 assert.match(build({walki:[...walki,battle("future","2026-12-28",[row("ALFA",200)])]}).season.reason,/Sprzeczne/);
 assert.equal(build({now:NaN}).week.ready,false);
});
test("damage and attendance awards use only the selected period and minimum samples",()=>{
 const w=[battle("old","2026-12-19",[row("ALFA",50,{obrazenia:90000})]),...Array.from({length:5},(_,i)=>battle("w"+i,"2026-12-"+(21+i),[row("ALFA",100+i,{obrazenia:10}),row("BRAVO",80+i,{obrazenia:20,bylNaWalce:i===2?null:true})]))];
 const r=build({walki:w});assert.equal(r.week.awards.find(a=>a.id==="don").name,"BRAVO");assert.equal(r.season.awards.find(a=>a.id==="don").name,"ALFA");assert.deepEqual(r.week.awards.filter(a=>a.id==="streak").map(a=>a.name),["ALFA"]);
});
