import {test} from "node:test";
import assert from "node:assert/strict";
import {planEventImport,selectEventImport} from "../src/smartImportEvent.mjs";
import {validateSmartImport} from "../src/smartImport.mjs";
const now=Date.parse("2026-12-12T12:00:00Z");
const at=ms=>new Date(now+ms).toISOString();
function fixture(){
 const ds=Array.from({length:7},(_,i)=>({id:"e"+i,numer:i+1,nazwa:"Deck "+i,karty:Array.from({length:9},(_,j)=>({nazwa:"Card "+j,typ:"diamentowa"}))}));
 const members=[{id:1,nazwa:"One",krag:8,kragEvent:1},{id:2,nazwa:"Two",krag:4,kragEvent:1}];
 const key="1_e0_Card 0",key2="1_e0_Card 1",key3="2_e0_Card 0";
 const main={czlonkowie:members,aktywnaWymiana:null,posiadane:{ordinary:true},walki:[1]};
 const event={eventEpoch:"epoch-a",talieEvent:ds,posiadaneEvent:{[key]:true,[key2]:true,[key3]:true},duplikatyEvent:{[key]:true,[key3]:true}};
 const base=structuredClone({data:at(-60000),eventEpoch:event.eventEpoch,eventImportVersion:1,czlonkowie:members,talieEvent:ds,posiadaneEvent:event.posiadaneEvent,duplikatyEvent:event.duplikatyEvent});
 const players=members.map((m,i)=>{
  const run=i+1,count=1,album={tryb:"auto",klatki:[{klatka:1,shell:true,y:700,odczyt:[run,count]},{klatka:2,shell:true,y:701,odczyt:[run,count]}]};
  return {id:m.id,nazwa:m.nazwa,czas_skanu:at(-30000),nick_tryb:"auto",runEvent:run,runEvent_po:run,licznikEvent:count,licznikEvent_po:count,odczytane:count,niepewne:0,kompletny:true,kontrola_licznikaEvent:"zgodny",album_przed:structuredClone(album),album_po:structuredClone(album),
   talie:ds.map((d,j)=>{const karty=d.karty.map((k,x)=>({nazwa:k.nazwa,status:j===0&&x===2?"DUPLIKAT":"BRAK"}));const values=karty.map(k=>k.status),f={tozsamosc:{ok:true},glowny:values,glowny_surowy:values,kontrolny:values,statusy:values,korekty:[]};return {numer:d.numer,talia_id:d.id,nazwa:d.nazwa,typ:"event",karty,precision:{klatki:[structuredClone(f),structuredClone(f)]}};})};
 });
 return {main,event,key,key2,key3,scan:{program:"family-event-import",wersja_importu:1,wersja:"1.0.1",zakres:"event",gotowy_do_importu:true,kompletny:true,zrodlo_wznowienia:null,eventEpoch:"epoch-a",katalog_przed:base,cel_id:["1","2"],pelny_gang:true,data_start:at(-50000),data:at(-1000),gracze:players}};
}
const plan=f=>planEventImport(f.scan,f.main,f.event,now);
test("full plan, default protected losses and indivisible circle",()=>{const f=fixture(),p=plan(f),s=selectEventImport(p,{ids:["1","2"],confirmedLosses:[]});assert.equal(p.length,2);assert.equal(s.skipped,2);assert.deepEqual(s.circles,[{id:"2",run:2}]);assert.equal(s.total,7);assert(!s.changes.some(c=>c.key===f.key||c.key===f.key2));assert.equal(s.changes.filter(c=>c.key===f.key3).length,2);});
test("confirming a loss removes ownership and duplicate together",()=>{const f=fixture(),s=selectEventImport(plan(f),{ids:["1"],confirmedLosses:[f.key]});assert.equal(s.changes.filter(c=>c.key===f.key&&c.value===false).length,2);assert.equal(s.skipped,1);assert.equal(s.circles.length,0);});
test("targeted import",()=>{const f=fixture();f.scan.cel_id=["2"];f.scan.gracze.shift();f.scan.pelny_gang=false;assert.equal(plan(f).length,1);});
test("explicit legacy epoch",()=>{const f=fixture();delete f.event.eventEpoch;f.scan.eventEpoch="legacy";f.scan.katalog_przed.eventEpoch="legacy";assert.equal(plan(f).length,2);});
test("explicit manual read",()=>{const f=fixture(),a=f.scan.gracze[0].album_przed;a.tryb="recznie";a.klatki.forEach(x=>x.odczyt=[1,null]);a.recznie_pola=[1];a.potwierdzone=[1,1];a.kontrola_po_recznym={y:701,odczyt:[1,null]};assert.equal(plan(f)[0].manual,true);});
test("ordinary fields and ordinary exchange independent",()=>{const f=fixture();f.main.posiadane={changed:true};f.main.czlonkowie[0].krag=9;f.main.aktywnaWymiana={typWymiany:"zwykla"};assert.equal(plan(f).length,2);});
test("ordinary importer rejects event report",()=>{const f=fixture();assert.throws(()=>validateSmartImport(f.scan,f.main,now));});
for(const [name,mutate] of [
 ["diagnostic format",f=>f.scan.program="family-event-auto"],["not ready",f=>f.scan.gotowy_do_importu=false],["resume",f=>f.scan.zrodlo_wznowienia="x"],["ordinary scope",f=>f.scan.zakres="zwykla"],
 ["old epoch reused deck IDs",f=>f.event.eventEpoch="epoch-b"],["missing baseline epoch",f=>delete f.scan.katalog_przed.eventEpoch],["missing marker",f=>delete f.scan.katalog_przed.eventImportVersion],["missing event",f=>f.event=null],
 ["legacy active exchange",f=>f.main.aktywnaWymiana={typWymiany:"event"}],["V4 active exchange",f=>f.main.aktywnaWymiana={typWymiany:"event",algorytm:"V4",eventV4Schema:1}],
 ["changed roster",f=>f.main.czlonkowie[0].nazwa="Other"],["changed event circle",f=>f.main.czlonkowie[0].kragEvent=2],["changed unrelated selected card",f=>f.event.posiadaneEvent["1_e1_Card 0"]=true],
 ["changed deck name",f=>f.event.talieEvent[0].nazwa="Other"],["changed card order",f=>f.event.talieEvent[0].karty.reverse()],["stale catalog",f=>f.scan.katalog_przed.data=at(-1800001)],["future report",f=>f.scan.data=at(1)],
 ["missing target",f=>f.scan.gracze.pop()],["duplicate target",f=>f.scan.cel_id[1]="1"],["incomplete",f=>f.scan.gracze[0].kompletny=false],["downgrade",f=>f.scan.gracze[0].runEvent=0],["wrong post run",f=>f.scan.gracze[0].runEvent_po=2],
 ["wrong counter",f=>f.scan.gracze[0].licznikEvent=2],["uncertainty",f=>f.scan.gracze[0].niepewne=1],["wrong frame",f=>f.scan.gracze[0].talie[0].precision.klatki[0].tozsamosc.ok=false],
 ["wrong classifier",f=>f.scan.gracze[0].talie[0].precision.klatki[0].glowny=["BRAK"]],["missing deck",f=>f.scan.gracze[0].talie.pop()],["wrong album",f=>f.scan.gracze[0].album_po.klatki[0].odczyt=[2,1]],["wrong correction",f=>f.scan.gracze[0].talie[0].precision.klatki[0].korekty=[{karta:1}]],
 ["manual without evidence",f=>f.scan.gracze[0].album_przed.tryb="recznie"],["false flag",f=>f.event.posiadaneEvent.bad=false]
])test("reject "+name,()=>{const f=fixture();mutate(f);assert.throws(()=>plan(f));});
test("selection cannot include foreign member or confirm unrelated card",()=>{const f=fixture(),p=plan(f);assert.throws(()=>selectEventImport(p,{ids:["3"],confirmedLosses:[]}));assert.throws(()=>selectEventImport(p,{ids:["1"],confirmedLosses:[f.key3]}));});
