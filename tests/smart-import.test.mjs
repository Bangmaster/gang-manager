import {test} from "node:test";
import assert from "node:assert/strict";
import {validateSmartImport,validateSmartWrites} from "../src/smartImport.mjs";
function fixture(now=Date.now()) {
 const talie=Array.from({length:15},(_,i)=>({id:"t"+i,numer:i+1,nazwa:"Talia "+i,karty:Array.from({length:9},(_,j)=>({nazwa:"Karta "+j,typ:"złota"}))}));
 const key="1_t0_Karta 0", current={czlonkowie:[{id:1,nazwa:"Test",krag:1}],talie,posiadane:{[key]:true},duplikaty:{}};
 const base=JSON.parse(JSON.stringify(current));base.data=new Date(now-60000).toISOString();
 const o={nazwa:"Test",run:1,czas_skanu:new Date(now-30000).toISOString(),aktualnosc:"aktualny",kontrola_licznika:"zgodny",licznik_kart:1,do_sprawdzenia:[],brakuje:[],talie:Object.fromEntries(talie.map(d=>[d.id,{typ:"zwykla",talia_id:d.id,nazwa:d.nazwa,karty:d.karty.map(k=>({nazwa:k.nazwa,status:d.id==="t0"&&k.nazwa==="Karta 0"?"posiada":"brak",dup:d.id==="t0"&&k.nazwa==="Karta 0"}))}]))};
 return {now,current,key,scan:{program:"skaner-kart",wersja_importu:1,zakres:"zwykla",kompletny:true,gotowy_do_importu:true,niepotwierdzona_kolejnosc:[],pelny_gang:true,cel_id:["1"],data:new Date(now-1000).toISOString(),katalog_przed:base,osoby:{"1":o}}};
}
const tests=[
 ["valid",f=>{},true],
 ["old format",f=>delete f.scan.wersja_importu,false],
 ["not ready",f=>f.scan.gotowy_do_importu=false,false],
 ["incomplete",f=>f.scan.kompletny=false,false],
 ["unconfirmed order",f=>f.scan.niepotwierdzona_kolejnosc=["Talia"],false],
 ["expired",f=>f.now+=31*60000,false],
 ["future",f=>f.now-=60000,false],
 ["stale catalog",f=>f.scan.katalog_przed.data=new Date(f.now-32*60000).toISOString(),false],
 ["changed unchanged card",f=>f.current.posiadane["1_t1_Karta 3"]=true,false],
 ["changed duplicate",f=>f.current.duplikaty[f.key]=true,false],
 ["changed run",f=>f.current.czlonkowie[0].krag=2,false],
 ["changed roster",f=>f.current.czlonkowie.push({id:2,nazwa:"New"}),false],
 ["changed deck order",f=>f.current.talie[0].karty.reverse(),false],
 ["event injection",f=>f.scan.osoby["1"].talie.t0.typ="event",false],
 ["wrong count",f=>f.scan.osoby["1"].licznik_kart=2,false],
 ["unknown card",f=>f.scan.osoby["1"].talie.t0.karty[0].nazwa="X",false],
 ["missing target",f=>f.scan.cel_id.push("2"),false],
 ["uncertain card",f=>f.scan.osoby["1"].talie.t0.karty[0].status="niepewne",false],
 ["event changes do not block ordinary import",f=>f.current.posiadaneEvent={abc:true},true],
 ["missing baseline",f=>delete f.scan.katalog_przed,false]
];
for(const [name,mutate,ok] of tests) test(name,()=>{const f=fixture();mutate(f);if(ok)assert.equal(validateSmartImport(f.scan,f.current,f.now),true);else assert.throws(()=>validateSmartImport(f.scan,f.current,f.now));});
test("event write blocked",()=>{const f=fixture();assert.throws(()=>validateSmartWrites(f.scan,f.current,[{doc:"event"}],[],f.now));});
test("correct write accepted",()=>{const f=fixture();assert.equal(validateSmartWrites(f.scan,f.current,[{doc:"zwykla",pole:"duplikaty",klucz:f.key,wart:true,kontrola:{osobaId:1}}],[],f.now),true);});
test("wrong write blocked",()=>{const f=fixture();assert.throws(()=>validateSmartWrites(f.scan,f.current,[{doc:"zwykla",pole:"posiadane",klucz:f.key,wart:null,kontrola:{osobaId:1}}],[],f.now));});

function resetFixture(){const f=fixture(),o=f.scan.osoby["1"];o.run=2;const run={id:1,nazwa:"Test",przed:1,run:2,karty:Object.values(o.talie).flatMap(d=>d.karty.map(k=>({taliaId:d.talia_id,karta:k.nazwa,status:k.status,nowyDup:k.dup})))};return {f,run};}
test("full run matches scan",()=>{const {f,run}=resetFixture();assert.equal(validateSmartWrites(f.scan,f.current,[],[run],f.now),true);});
test("run cannot omit card",()=>{const {f,run}=resetFixture();run.karty.pop();assert.throws(()=>validateSmartWrites(f.scan,f.current,[],[run],f.now));});
test("run cannot substitute old card state",()=>{const {f,run}=resetFixture();run.karty[0].nowyDup=false;assert.throws(()=>validateSmartWrites(f.scan,f.current,[],[run],f.now));});
test("run cannot be skipped when writing its cards",()=>{const {f}=resetFixture();assert.throws(()=>validateSmartWrites(f.scan,f.current,[{doc:"zwykla",pole:"duplikaty",klucz:f.key,wart:true,kontrola:{osobaId:1}}],[],f.now));});

test("K6 to K7 full import, rejects invalid high circles",()=>{const {f,run}=resetFixture();f.current.czlonkowie[0].krag=6;f.scan.katalog_przed.czlonkowie[0].krag=6;f.scan.osoby["1"].run=7;run.przed=6;run.run=7;assert.equal(validateSmartWrites(f.scan,f.current,[],[run],f.now),true);f.scan.osoby["1"].run=1001;assert.throws(()=>validateSmartImport(f.scan,f.current,f.now));});
