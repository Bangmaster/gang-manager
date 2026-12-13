import {test} from "node:test";
import assert from "node:assert/strict";
import {planEventImport,selectEventImport,eventImportEpoch,eventImportManifest,assertEventImportManifest,compareEventImportReadback,verifyEventImportServer} from "../src/smartImportEvent.mjs";
import {validateSmartImport} from "../src/smartImport.mjs";
const now=Date.parse("2026-12-12T12:00:00Z");
import {eventImportFixture} from "./smart-import-event-fixture.mjs";
const at=ms=>new Date(now+ms).toISOString();
const fixture=()=>eventImportFixture(now);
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
 ["legacy active exchange",f=>f.main.aktywnaWymiana={typWymiany:"event"}],["V4 active exchange",f=>f.main.aktywnaWymiana={typWymiany:"event",algorytm:"V4",eventV4Schema:1}],["V4 guarded malformed round",f=>f.main.aktywnaWymiana={typWymiany:"zwykla",eventV4Schema:1}],["V4 algorithm marker only",f=>f.main.aktywnaWymiana={algorytm:"event-v4"}],
 ["changed roster",f=>f.main.czlonkowie[0].nazwa="Other"],["changed event circle",f=>f.main.czlonkowie[0].kragEvent=2],["changed unrelated selected card",f=>f.event.posiadaneEvent["1_e1_Card 0"]=true],
 ["changed deck name",f=>f.event.talieEvent[0].nazwa="Other"],["changed card order",f=>f.event.talieEvent[0].karty.reverse()],["stale catalog",f=>f.scan.katalog_przed.data=at(-1800001)],["future report",f=>f.scan.data=at(1)],
 ["missing target",f=>f.scan.gracze.pop()],["duplicate target",f=>f.scan.cel_id[1]="1"],["incomplete",f=>f.scan.gracze[0].kompletny=false],["downgrade",f=>f.scan.gracze[0].runEvent=0],["wrong post run",f=>f.scan.gracze[0].runEvent_po=2],
 ["wrong counter",f=>f.scan.gracze[0].licznikEvent=2],["uncertainty",f=>f.scan.gracze[0].niepewne=1],["wrong frame",f=>f.scan.gracze[0].talie[0].precision.klatki[0].tozsamosc.ok=false],
 ["wrong classifier",f=>f.scan.gracze[0].talie[0].precision.klatki[0].glowny=["BRAK"]],["missing deck",f=>f.scan.gracze[0].talie.pop()],["wrong album",f=>f.scan.gracze[0].album_po.klatki[0].odczyt=[2,1]],["wrong correction",f=>f.scan.gracze[0].talie[0].precision.klatki[0].korekty=[{karta:1}]],
 ["manual without evidence",f=>f.scan.gracze[0].album_przed.tryb="recznie"],["false flag",f=>f.event.posiadaneEvent.bad=false]
])test("reject "+name,()=>{const f=fixture();mutate(f);assert.throws(()=>plan(f));});
test("selection cannot include foreign member or confirm unrelated card",()=>{const f=fixture(),p=plan(f);assert.throws(()=>selectEventImport(p,{ids:["3"],confirmedLosses:[]}));assert.throws(()=>selectEventImport(p,{ids:["1"],confirmedLosses:[f.key3]}));});

test("restore generation binds unchanged event and rejects every old catalogue",()=>{
 const f=fixture(),epoch=f.event.eventEpoch;
 f.main.eventImportRestoreRevision="abcdefghijklmnopqrst";
 assert.throws(()=>plan(f),/przywrócono backup/);
 const token=eventImportEpoch(f.main,f.event);assert.notEqual(token,epoch);assert.equal(f.event.eventEpoch,epoch);
 f.scan.eventEpoch=token;f.scan.katalog_przed.eventEpoch=token;assert.equal(plan(f).length,2);
 f.main.eventImportRestoreRevision="ABCDEFGHIJKLMNOPQRST";assert.throws(()=>plan(f),/przywrócono backup/);
});
test("malformed restore generation fails closed without changing ordinary data",()=>{
 const f=fixture();for(const bad of [null,"",1,"short","abcdefghijklmnopqrs!"]){f.main.eventImportRestoreRevision=bad;assert.equal(eventImportEpoch(f.main,f.event),null);assert.throws(()=>plan(f));}
});
test("legacy actual epoch remains supported and restore binds legacy imports",()=>{
 const f=fixture();delete f.event.eventEpoch;assert.equal(eventImportEpoch(f.main,f.event),"legacy");
 f.main.eventImportRestoreRevision="abcdefghijklmnopqrst";const token=eventImportEpoch(f.main,f.event);
 f.scan.eventEpoch=f.scan.katalog_przed.eventEpoch=token;assert.equal(plan(f).length,2);assert.equal("eventEpoch" in f.event,false);
});
test("ordinary catalogue export token remains stable until a restore or event reset",()=>{
 const f=fixture();assert.equal(eventImportEpoch(f.main,f.event),f.event.eventEpoch);
 f.main.eventImportRestoreRevision="abcdefghijklmnopqrst";const token=eventImportEpoch(f.main,f.event);
 f.main.posiadane={other:true};assert.equal(eventImportEpoch(f.main,f.event),token);
 f.event.eventEpoch="epoch-new";assert.notEqual(eventImportEpoch(f.main,f.event),token);
});

function guardFixture(selection={ids:["1","2"],confirmedLosses:[]}){
 const f=fixture(),chosen=selectEventImport(plan(f),selection),manifest=eventImportManifest(f.scan,selection);
 assertEventImportManifest(manifest,manifest,chosen);
 const e=structuredClone(f.event),m=structuredClone(f.main);
 for(const z of chosen.changes){if(z.value)e[z.pole][z.key]=true;else delete e[z.pole][z.key];}
 for(const c of chosen.circles)m.czlonkowie.find(p=>String(p.id)===c.id).kragEvent=c.run;
 return {f,chosen,manifest,m,e};
}
test("GUARD exact flag identities, not equal count",()=>{
 const {chosen,manifest}=guardFixture(),wrong=structuredClone(chosen);wrong.changes[0].key="wrong";
 assert.throws(()=>assertEventImportManifest(manifest,manifest,wrong),/GUARD/);
 assert.throws(()=>assertEventImportManifest(manifest,{...manifest,ids:["1"]},chosen),/GUARD/);
});
test("GUARD detects changed unchanged slot, two missing flags and wrong circle",()=>{
 const {manifest,m,e}=guardFixture();assert.equal(compareEventImportReadback(manifest,m,e).status,"verified");
 delete e.posiadaneEvent["1_e0_Card 2"];delete e.duplikatyEvent["1_e0_Card 2"];e.posiadaneEvent["1_e1_Card 0"]=true;m.czlonkowie[1].kragEvent=1;
 const r=compareEventImportReadback(manifest,m,e);assert.equal(r.status,"mismatch");assert.equal(r.checkedSlots,126);assert.equal(r.mismatches.length,3);
});
test("GUARD skipped losses retain original flags, exclusions not compared",()=>{
 const {manifest,m,e}=guardFixture({ids:["1"],confirmedLosses:[]});delete e.posiadaneEvent["2_e0_Card 0"];delete e.duplikatyEvent["2_e0_Card 0"];
 const r=compareEventImportReadback(manifest,m,e);assert.equal(r.status,"verified");assert.equal(r.checkedSlots,63);assert.equal(r.skipped.length,2);assert.equal(r.excluded.length,1);
 delete e.posiadaneEvent["1_e0_Card 0"];assert.equal(compareEventImportReadback(manifest,m,e).status,"mismatch");
});
test("GUARD epoch, roster, deck or active round changed after commit",()=>{
 for(const mutate of [(m,e)=>e.eventEpoch="next",(m,e)=>m.czlonkowie[0].nazwa="other",(m,e)=>e.talieEvent[0].nazwa="other",(m,e)=>m.aktywnaWymiana={typWymiany:"event"}]){
  const {manifest,m,e}=guardFixture();mutate(m,e);assert.equal(compareEventImportReadback(manifest,m,e).status,"context_changed");
 }
});
test("GUARD server failures, cache and pending overlays never verify",async()=>{
 const {manifest,m,e}=guardFixture();
 const snap=(data,metadata={fromCache:false,hasPendingWrites:false})=>({metadata,exists:()=>true,data:()=>data});
 assert.equal((await verifyEventImportServer(manifest,async()=>[snap(m),snap(e)])).status,"verified");
 for(const metadata of [{fromCache:true,hasPendingWrites:false},{fromCache:false,hasPendingWrites:true},{}])assert.equal((await verifyEventImportServer(manifest,async()=>[snap(m),snap(e,metadata)])).status,"unavailable");
 assert.equal((await verifyEventImportServer(manifest,async()=>{throw Error("offline")})).status,"unavailable");
});

test("GUARD targeted scan separates not-scanned members from excluded selections",()=>{
 const f=fixture();f.scan.cel_id=["2"];f.scan.gracze.shift();f.scan.pelny_gang=false;
 const selection={ids:["2"],confirmedLosses:[]},manifest=eventImportManifest(f.scan,selection);
 assertEventImportManifest(manifest,manifest,selectEventImport(plan(f),selection));
 assert.equal(manifest.notScanned.length,1);assert.equal(manifest.notScanned[0].id,"1");assert.equal(manifest.excluded.length,0);
});
