import {test} from "node:test";
import assert from "node:assert/strict";
import {validateSmartImport,validateSmartWrites,mainImportManifest,compareMainImportReadback,verifyMainImportServer} from "../src/smartImport.mjs";
import {fixture,mainGuardFixture} from "./smart-import-main-fixture.mjs";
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
const approval=(f,selection={ids:f.scan.cel_id,confirmedLosses:[]})=>({selection,manifest:mainImportManifest(f.scan,selection)});
const verify=(f,a,changes=a.manifest.changes,runs=a.manifest.runs)=>validateSmartWrites(f.scan,f.current,changes,runs,f.now,a);
test("correct write accepted",()=>{const f=fixture(),a=approval(f);assert.equal(verify(f,a),true);assert.equal(a.manifest.changes.length,1);assert.equal(a.manifest.changes[0].pole,"duplikaty");});
test("event write blocked",()=>{const f=fixture(),a=approval(f);assert.throws(()=>verify(f,a,[{...a.manifest.changes[0],doc:"event"}]));});
test("wrong write blocked",()=>{const f=fixture(),a=approval(f);assert.throws(()=>verify(f,a,[{...a.manifest.changes[0],wart:null}]));});
test("missing approval rejected",()=>{const f=fixture(),a=approval(f);assert.throws(()=>validateSmartWrites(f.scan,f.current,a.manifest.changes,[],f.now),/GUARD/);});
function resetFixture(){const f=fixture();f.scan.osoby["1"].run=2;return f;}
test("full run matches scan",()=>{const f=resetFixture(),a=approval(f);assert.equal(verify(f,a),true);assert.equal(a.manifest.runs[0].karty.length,135);});
test("run cannot omit card",()=>{const f=resetFixture(),a=approval(f),runs=structuredClone(a.manifest.runs);runs[0].karty.pop();assert.throws(()=>verify(f,a,a.manifest.changes,runs));});
test("run cannot substitute old card state",()=>{const f=resetFixture(),a=approval(f),runs=structuredClone(a.manifest.runs);runs[0].karty[0].nowyDup=false;assert.throws(()=>verify(f,a,a.manifest.changes,runs));});
test("run cannot be skipped when writing its cards",()=>{const f=resetFixture(),a=approval(f);assert.throws(()=>verify(f,a,a.manifest.changes,[]));});
test("K6 to K7 full import, rejects invalid high circles",()=>{const f=resetFixture();f.current.czlonkowie[0].krag=6;f.scan.katalog_przed.czlonkowie[0].krag=6;f.scan.osoby["1"].run=7;assert.equal(verify(f,approval(f)),true);f.scan.osoby["1"].run=1001;assert.throws(()=>validateSmartImport(f.scan,f.current,f.now));});
test("MAIN GUARD rejects a one-of-three truncated selected plan",()=>{const f=mainGuardFixture(),a=approval(f,{ids:["1"],confirmedLosses:[]});const adds=a.manifest.changes.filter(z=>z.pole==="posiadane"&&z.wart===true);assert.equal(adds.length,3);assert.throws(()=>verify(f,a,[adds[0]],[]),/GUARD/);assert.equal(verify(f,a),true);});
test("MAIN GUARD rejects same-count substitution, duplicate, prior-state drift or changed approval",()=>{
 const f=mainGuardFixture(),a=approval(f),changes=a.manifest.changes;
 for(const bad of [[{...changes[0],klucz:"wrong"},...changes.slice(1)],[changes[0],changes[0],...changes.slice(2)],[{...changes[0],przed:!changes[0].przed},...changes.slice(1)]])assert.throws(()=>verify(f,a,bad),/GUARD/);
 assert.throws(()=>verify(f,{...a,manifest:{...a.manifest,total:0}}),/GUARD/);
});
test("MAIN GUARD protects possession loss and its duplicate, not duplicate-only loss",()=>{
 const f=mainGuardFixture(),a=approval(f,{ids:["1"],confirmedLosses:[]});
 assert.equal(a.manifest.skipped.length,1);assert.equal(a.manifest.excluded.length,2);
 assert(!a.manifest.changes.some(z=>z.klucz==="1_t0_Karta 0"));
 assert(a.manifest.changes.some(z=>z.klucz==="1_t0_Karta 4"&&z.pole==="duplikaty"&&z.wart===null));
 const b=approval(f,{ids:["1"],confirmedLosses:["1_t0_Karta 0"]});
 assert.equal(b.manifest.changes.filter(z=>z.klucz==="1_t0_Karta 0"&&z.wart===null).length,2);
 assert.throws(()=>approval(f,{ids:["1"],confirmedLosses:["1_t0_Karta 4"]}),/GUARD/);
 assert.throws(()=>approval(f,{ids:["1"],confirmedLosses:["2_t0_Karta 0"]}),/GUARD/);
});
function applied(f,a){
 const m=structuredClone(f.current);
 for(const z of a.manifest.changes){if(z.wart)m[z.pole][z.klucz]=true;else delete m[z.pole][z.klucz];}
 for(const r of a.manifest.runs)m.czlonkowie.find(p=>String(p.id)===r.id).krag=r.run;
 return m;
}
test("MAIN GUARD checks all 2700 slots including unchanged, protected losses and circles",()=>{
 const f=mainGuardFixture(Date.now(),20),a=approval(f),m=applied(f,a);
 const r=compareMainImportReadback(a.manifest,m);assert.equal(r.status,"verified");assert.equal(r.checkedSlots,2700);assert.equal(r.checkedCircles,20);
 delete m.posiadane["1_t0_Karta 1"];delete m.posiadane["1_t0_Karta 2"];m.posiadane["1_t1_Karta 5"]=true;m.czlonkowie[1].krag=1;
 const bad=compareMainImportReadback(a.manifest,m);assert.equal(bad.status,"mismatch");assert.equal(bad.mismatches.length,4);
});
test("MAIN GUARD selected and not scanned distinguished; event changes ignored",()=>{
 const f=mainGuardFixture();delete f.scan.osoby["3"];f.scan.cel_id=["1","2"];f.scan.pelny_gang=false;
 const a=approval(f,{ids:["1"],confirmedLosses:[]}),m=applied(f,a);
 m.czlonkowie[1].kragEvent=7;m.posiadaneEvent={new:true};m.posiadane["2_t1_Karta 5"]=true;
 const r=compareMainImportReadback(a.manifest,m);assert.equal(r.status,"verified");assert.equal(r.checkedSlots,135);assert.equal(r.excluded.length,1);assert.equal(r.notScanned.length,1);
});
test("MAIN GUARD readback never verifies cache, pending, offline, changed roster or deck",async()=>{
 const f=mainGuardFixture(),a=approval(f),m=applied(f,a);
 const snap=(data,metadata={fromCache:false,hasPendingWrites:false})=>({metadata,exists:()=>true,data:()=>data});
 assert.equal((await verifyMainImportServer(a.manifest,async()=>snap(m))).status,"verified");
 for(const metadata of [{fromCache:true,hasPendingWrites:false},{fromCache:false,hasPendingWrites:true},{}])assert.equal((await verifyMainImportServer(a.manifest,async()=>snap(m,metadata))).status,"unavailable");
 assert.equal((await verifyMainImportServer(a.manifest,async()=>{throw Error("offline")})).status,"unavailable");
 const renamed=structuredClone(m);renamed.czlonkowie[0].nazwa="Other";assert.equal(compareMainImportReadback(a.manifest,renamed).status,"context_changed");
 const deck=structuredClone(m);deck.talie[0].nazwa="Other";assert.equal(compareMainImportReadback(a.manifest,deck).status,"context_changed");
});

test("HARDEN MAIN rejects malformed map entries before import and after readback",()=>{
 for(const bad of ["false",false,0,1,null,{},[]]){
  const f=fixture(),a=approval(f),m=applied(f,a);f.current.posiadane[f.key]=bad;m.posiadane[f.key]=bad;
  assert.throws(()=>validateSmartImport(f.scan,f.current,f.now),/flagi/);
  assert.equal(compareMainImportReadback(a.manifest,m).status,"context_changed");
 }
 for(const bad of [null,[],false,"empty"]){
  const f=fixture(),a=approval(f),m=applied(f,a);f.current.duplikaty=bad;m.duplikaty=bad;
  assert.throws(()=>validateSmartImport(f.scan,f.current,f.now),/flagi/);assert.equal(compareMainImportReadback(a.manifest,m).status,"context_changed");
 }
});
test("HARDEN MAIN absent legacy circle is K1; malformed explicit circle never verified",()=>{
 const f=fixture(),a=approval(f),m=applied(f,a);
 delete f.current.czlonkowie[0].krag;delete m.czlonkowie[0].krag;
 assert.equal(validateSmartImport(f.scan,f.current,f.now),true);assert.equal(compareMainImportReadback(a.manifest,m).status,"verified");
 for(const bad of [0,null,false,"1",-1,1001]){
  f.current.czlonkowie[0].krag=bad;m.czlonkowie[0].krag=bad;
  assert.throws(()=>validateSmartImport(f.scan,f.current,f.now),/krąg/);
  assert.equal(compareMainImportReadback(a.manifest,m).status,"context_changed");
 }
});
test("HARDEN MAIN binds approval and readback to restore revision, legacy scan unchanged",()=>{
 const f=fixture(),a=approval(f),m=applied(f,a),revision="abcdefghijklmnopqrst";
 f.current.eventImportRestoreRevision=revision;m.eventImportRestoreRevision=revision;
 assert.throws(()=>verify(f,a),/GUARD/);
 assert.equal(compareMainImportReadback(a.manifest,m).status,"context_changed");
 const b={selection:a.selection,manifest:mainImportManifest(f.scan,a.selection,revision)};
 assert.equal(verify(f,b),true);assert.equal(compareMainImportReadback(b.manifest,m).status,"verified");
 m.eventImportRestoreRevision="ABCDEFGHIJKLMNOPQRST";assert.equal(compareMainImportReadback(b.manifest,m).status,"context_changed");
});
