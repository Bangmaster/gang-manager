import test from "node:test";
import assert from "node:assert/strict";
import {strictJSON,loadWarBackup,applyStrategy,buildComparison,simulateSettings,MAX_BACKUP_BYTES} from "./command-real-data-core.mjs";
const now="2026-12-26T14:00:00Z";
const row=(nazwa,poziom,obrazenia,flag=false)=>({nazwa,poziom,poziomNiepewny:flag,obrazenia,bylNaWalce:true,tarcze:0});
const backup={wersja:"2.0",data:now,main:{czlonkowie:[{id:"a",nazwa:"ALFA",pin:"NOT_USED"},{id:"b",nazwa:"BRAVO"}],walki:[
 {id:"w1",nazwa:"Pierwsza",data:"2026-12-20T22:59:00Z",gracze:[row("ALFA",100,100),row("BRAVO",100,0)]},
 {id:"w2",nazwa:"Druga",data:"2026-12-20T23:00:00Z",gracze:[row("ALFA",110,200),row("BRAVO",100,0)]},
 {id:"w3",nazwa:"Trzecia",data:"2026-12-23T12:00:00Z",gracze:[{...row("ALFA",120,400,true),obrazeniaNiepewne:true},row("BRAVO",100,0)]},
 {id:"w4",nazwa:"Czwarta",data:"2026-12-26T12:00:00Z",gracze:[row("ALFA",130,200),row("BRAVO",100,0)]}
],aktywnaWymiana:null},chat:{sekret:"NOT_USED"},historia:{historia:"[]"}};
const pack=x=>JSON.stringify(x),load=()=>loadWarBackup(pack(backup));
test("backup validates format and keeps source battle flags while discarding unrelated private data",()=>{
 const l=load();assert.equal(l.now,Date.parse(now));assert.deepEqual(l.data.walki,backup.main.walki);assert.equal(l.data.czlonkowie[0].pin,undefined);assert.equal(l.data.chat,undefined);assert.equal(l.historyReady,true);
 for(const x of [{}, {...backup,wersja:"1.0"},{...backup,data:"invalid"},{...backup,main:{...backup.main,walki:null}},{...backup,main:{...backup.main,czlonkowie:[]}}])assert.throws(()=>loadWarBackup(pack(x)));
 assert.throws(()=>strictJSON('{"a":1,"a":2}'));assert.throws(()=>strictJSON('{"a":1,"\\u0061":2}'));assert.throws(()=>strictJSON('{"__proto__":{}}'));assert.throws(()=>strictJSON(' '.repeat(MAX_BACKUP_BYTES+1)));
});
test("season/warsaw week parity, recorded OCR reading, actual zero, guarded/raw separation",()=>{
 const l=load(),data=applyStrategy(l,"LVL"),c=buildComparison(data,l.now),a=c.forPlayer("ALFA"),z=c.forPlayer("BRAVO");
 assert.equal(a.status,"PROVISIONAL");assert.deepEqual([a.wLvl,a.cLvl,a.pLvl,a.rLvl],[30,30,30,30]);assert.deepEqual([a.weekWalk,a.weekCommand],[20,20]);assert.equal(a.level.omitted,0);assert.equal(a.level.uncertain,1);assert.equal(a.level.samples,4);assert.equal(a.priorityValue,30);assert.equal(a.priorityVerified,false);
 assert.equal(z.wLvl,0);assert.equal(z.wDmg,0);assert.equal(z.pDmg,0);
 const dmg=buildComparison(applyStrategy(l,"DMG"),l.now).forPlayer("ALFA");assert.equal(dmg.wDmg,900);assert.equal(dmg.pDmg,900);assert.equal(dmg.priorityValue,900);assert.equal(dmg.priorityVerified,false);assert.equal(dmg.priorityRecorded,900);
});
test("saved mode never infers a strategy, local mode doesn't mutate input",()=>{const l=load(),before=pack(l);assert.equal(applyStrategy(l,"saved").warStrategyV1,null);assert.equal(applyStrategy(l,"DMG").warStrategyV1.changes[0].mode,"DMG");assert.equal(pack(l),before);});
test("conflicting duplicate battle, ambiguity, and missing history are not accepted as agreement",()=>{
 const conflict=loadWarBackup(pack({...backup,main:{...backup.main,walki:[...backup.main.walki,{...backup.main.walki[0],gracze:[]}]}}));assert.equal(buildComparison(conflict.data,conflict.now).forPlayer("ALFA").status,"HOLD");
 const dupe=loadWarBackup(pack({...backup,main:{...backup.main,czlonkowie:[...backup.main.czlonkowie,{id:"a2",nazwa:"ALFA"}]},historia:{historia:"broken"}}));assert.equal(dupe.historyReady,false);assert.equal(buildComparison(dupe.data,dupe.now).forPlayer("ALFA").status,"ID");
});
test("zero differs from missing data",()=>{
 const l=load();const data={...l.data,walki:[]};const r=buildComparison(data,l.now).forPlayer("ALFA");assert.equal(r.status,"MISSING");assert.equal(r.wLvl,null);assert.equal(r.wDmg,null);
});

test("27 recorded battles, five OCR warnings, same LVL and DMG in all available models",()=>{
 const walki=Array.from({length:27},(_,i)=>({id:"w"+i,data:new Date(Date.parse("2026-11-25T10:00:00Z")+i*86400000).toISOString(),gracze:[{...row("ALFA",1000+Math.round(i<=21?406*i/21:406+75*(i-21)/5),100,i>=22),obrazeniaNiepewne:i>=22}]}));
 const l=loadWarBackup(pack({...backup,main:{...backup.main,walki}})),r=buildComparison(applyStrategy(l,"LVL"),l.now).forPlayer("ALFA");
 assert.deepEqual([r.wLvl,r.cLvl,r.pLvl,r.rLvl,r.priorityValue],[481,481,481,481,481]);assert.equal(r.level.samples,27);assert.equal(r.level.omitted,0);assert.equal(r.level.uncertain,5);assert.equal(r.wDmg,2700);assert.equal(r.status,"PROVISIONAL");
 const dmg=buildComparison(applyStrategy(l,"DMG"),l.now).forPlayer("ALFA");assert.equal(dmg.priorityValue,2700);assert.equal(dmg.priorityVerified,false);
});
test("local season settings preserve data and separate region from metric",()=>{
 const l=load(),before=pack(l),s=simulateSettings(l.data,{mode:"LVL",region:"asia",fromSeasonStart:true},"admin",l.now);
 const d={...l.data,warStrategyV1:s.state},n=simulateSettings(d,{region:"europe"},"admin",s.now);assert.equal(n.state.region,"europe");assert.deepEqual(n.state.changes,s.state.changes);assert.equal(pack(l),before);assert.throws(()=>simulateSettings(d,{region:"asia"},"zastepca",s.now));
});
