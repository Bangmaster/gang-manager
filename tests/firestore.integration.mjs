import assert from "node:assert/strict";
import {eventImportFixture} from "./smart-import-event-fixture.mjs";
import {fixture,mainGuardFixture} from "./smart-import-main-fixture.mjs";
import {mainImportManifest} from "../src/smartImport.mjs";
import {eventImportEpoch,eventImportManifest} from "../src/smartImportEvent.mjs";
import {snapshotKey,signals} from "../src/v4Safety.mjs";
import {warsawDay,shiftDay,readCalendarMeta} from "../src/calendarEvents.mjs";
import {membershipExpectation,readMembership,MEMBERSHIP_FIELD} from "../src/eventV4Membership.mjs";
import {ASSET_KEYS,IDENTITY_FIELD} from "../src/familyIdentities.mjs";
import {WAR_IDENTITY_FIELD,planLabAppend,prepareWarIdentityReview,confirmWarIdentityReview,prepareLabHistoricalReview,readLabIdentityVisual,labDocumentBytes,identityMetadataBytes,newBattleIdentityRosterKey,prepareAutomaticWarIdentityReview,automaticWarIdentityConfirmation} from "../src/warIdentityLab.mjs";
import {prepareIdentityAssignment,prepareIdentityRestoreReview} from "../src/identityManagement.mjs";
import {makeEventPublicationRequest} from "../src/eventV4Publication.mjs";
import {prepareEventCollections} from "../src/eventV4LiveData.mjs";
import {prepareEventPreview} from "../src/eventV4PreviewInput.mjs";
import {solveEventV4} from "../src/eventV4Priority.mjs";
import {demoFixture} from "../src/eventV4Demo.mjs";
import { test, after, beforeEach } from "node:test";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { setDoc, getDocFromServer, doc, getDocs, collection, terminate, disableNetwork, enableNetwork, runTransaction } from "firebase/firestore";

const project = "demo-family-scanner";
if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080") throw new Error("Local Firestore emulator required.");
const src = await readFile(new URL("../src/firebase.js", import.meta.url), "utf8");
const configPattern = /const firebaseConfig = \{[\s\S]*?\};/g;
if ([...src.matchAll(configPattern)].length !== 1 || src.split("export const db = getFirestore(app);").length !== 2) throw new Error("Firebase initialization changed; refusing to run.");
const logicSrc=await readFile(new URL("../src/gangiLogika.js",import.meta.url),"utf8");
const logicUrl="data:text/javascript;base64,"+Buffer.from(logicSrc).toString("base64");
const isolated = src.replace('"./warStrategy.mjs"','"../src/warStrategy.mjs"').replace('"./walkiQuality.js"','"../src/walkiQuality.js"').replace('"./liga.mjs"','"../src/liga.mjs"').replace("const verification=await sprawdzSmartImport(approval.manifest);","await globalThis.__familyImportTestAfterCommit?.('main',approval.manifest);const verification=await sprawdzSmartImport(approval.manifest);").replace("const verification=await sprawdzSmartImportEvent(manifest);","await globalThis.__familyImportTestAfterCommit?.('event',manifest);const verification=await sprawdzSmartImportEvent(manifest);").replace('"./gangiLogika.js"',JSON.stringify(logicUrl)).replace('"./calendarEvents.mjs"','"../src/calendarEvents.mjs"').replace('"./exchangeIntelligenceCapture.mjs"','"../src/exchangeIntelligenceCapture.mjs"').replace('"./v4Safety.mjs"','"../src/v4Safety.mjs"').replace('"./ordinaryFairHistory.mjs"','"../src/ordinaryFairHistory.mjs"').replace('"./eventV4Membership.mjs"','"../src/eventV4Membership.mjs"').replace('"./eventV4Publication.mjs"','"../src/eventV4Publication.mjs"').replace('"./eventV4Lifecycle.mjs"','"../src/eventV4Lifecycle.mjs"').replace('"./smartImport.mjs"','"../src/smartImport.mjs"').replace('"./smartImportRepair.mjs"','"../src/smartImportRepair.mjs"').replace('"./smartImportEvent.mjs"','"../src/smartImportEvent.mjs"').replace('"./circleRewards.mjs"','"../src/circleRewards.mjs"').replace('"./activeReplacement.mjs"','"../src/activeReplacement.mjs"').replace('"./walkiAttendance.mjs"','"../src/walkiAttendance.mjs"').replace('"./identityLifecycle.mjs"','"../src/identityLifecycle.mjs"').replace('"./identityWriteAdapter.mjs"','"../src/identityWriteAdapter.mjs"').replace("export const identityEmulatorActive=identityLocalBuild;","export const identityEmulatorActive=true;").replace(configPattern, 'const firebaseConfig = {projectId:"demo-family-scanner",apiKey:"fake-key",appId:"1:123:web:test"};')
  .replace("export const db = getFirestore(app);", 'export const db = getFirestore(app);\nconnectFirestoreEmulator(db, "127.0.0.1", 8080);');
if (isolated.includes("gang-wymiana")) throw new Error("Production configuration remains in test module.");
const temp = new URL("./firebase-isolated.generated.mjs", import.meta.url);
await writeFile(temp, 'import { connectFirestoreEmulator } from "firebase/firestore";\n'+isolated);
let api;
try { api = await import(temp.href); } finally { await unlink(temp); }
const db = api.db;
const mainRef = doc(db,"gang","main"), eventRef = doc(db,"gang","event");
const calendarRef=doc(db,"gang","kalendarz");
const calendar=async()=>JSON.parse((await read(calendarRef))?.eventy??"{}");
const key="1_t_Card", ek="1_e_Event";
const main = {czlonkowie:[{id:1,nazwa:"Test"}],talie:[{id:"t",karty:[{nazwa:"Card"}]}],posiadane:{[key]:true,other:true},duplikaty:{[key]:true},walki:[1]};
const event = {talieEvent:[{id:"e",karty:[{nazwa:"Event"}]}],posiadaneEvent:{},duplikatyEvent:{}};
const z={doc:"zwykla",pole:"duplikaty",klucz:key,wart:null,przed:true,kontrola:{osobaId:1,osoba:"Test",taliaId:"t",karta:"Card",mam:true,dup:true}};
const ev={doc:"event",pole:"posiadaneEvent",klucz:ek,wart:true,przed:false,kontrola:{osobaId:1,osoba:"Test",taliaId:"e",karta:"Event",mam:false,dup:false}};
const read=async r=>(await getDocFromServer(r)).data();
const backups=async()=> (await getDocs(collection(db,"gang_backupy"))).docs.filter(d=>d.data().kind!=="event");
beforeEach(async()=>{
  const response=await fetch("http://127.0.0.1:8080/emulator/v1/projects/"+project+"/databases/(default)/documents",{method:"DELETE"});
  assert.ok(response.ok);
  await setDoc(mainRef, main);
  await setDoc(eventRef, event);
});
after(async()=>terminate(db));

test("Import main and event atomically; restore paired backup",async()=>{
  assert.equal(await api.zapiszKartyHurtem([z,ev]),true);
  assert.deepEqual((await read(mainRef)).posiadane,main.posiadane);
  assert.deepEqual((await read(mainRef)).duplikaty,{});
  assert.equal((await read(eventRef)).posiadaneEvent[ek],true);
  const copies=await backups(); assert.equal(copies.length,1);
  assert.deepEqual(copies[0].data().main,main);
  await api.przywrocAutoBackup(copies[0].id);
  const {[MEMBERSHIP_FIELD]:memory,eventImportRestoreRevision:restoreRevision,...restored}=await read(mainRef);assert.deepEqual(restored,main);assert.equal(memory.version,1);assert.deepEqual(memory.approvals,[]);assert.ok(memory.revision);assert.equal(restoreRevision,memory.revision);
  assert.deepEqual(await read(eventRef),event);
});

test("Stale paired flag rejects all changes",async()=>{
  const changed={...main,posiadane:{other:true}};
  await setDoc(mainRef,changed);
  await assert.rejects(api.zapiszKartyHurtem([z,ev]));
  assert.deepEqual(await read(mainRef),changed);
  assert.deepEqual(await read(eventRef),event);
  assert.equal((await backups()).length,0);
});

test("Emulator rules deny backup: no card writes committed",async()=>{
  const blocked={...main,testBlockBackup:true};
  await setDoc(mainRef,blocked);
  await assert.rejects(api.zapiszKartyHurtem([z,ev]));
  assert.deepEqual(await read(mainRef),blocked);
  assert.deepEqual(await read(eventRef),event);
  assert.equal((await backups()).length,0);
});

test("Full restore blocked when safety copy is denied",async()=>{
  const blocked={...main,testBlockBackup:true};
  await setDoc(mainRef,blocked);
  await assert.rejects(api.przywrocPelnyBackup({main:{...main,posiadane:{},duplikaty:{}}}));
  assert.deepEqual(await read(mainRef),blocked);
});

test("Full export and restore preserves omitted sections and replaces maps",async()=>{
  await setDoc(doc(db,"gang","historia"),{historia:"[]"});
  await setDoc(doc(db,"gang","kalendarz"),{eventy:"[]"});
  await setDoc(doc(db,"gang_data","taktyka"),{notatki:"x"});
  await setDoc(doc(db,"gang_data","chat"),{wiadomosci:[1]});
  const exported=await api.pobierzPelnyBackup();
  assert.deepEqual(Object.keys(exported).sort(),["chat","event","gangi","historia","kalendarz","main","taktyka"]);
  await api.przywrocPelnyBackup({main:{...main,posiadane:{},duplikaty:{}}});
  assert.deepEqual((await read(mainRef)).posiadane,{});
  assert.deepEqual(await read(eventRef),event);
  const copies=await backups();
  assert.equal(copies.length,1);
  assert.ok(copies[0].data().extraBackupIds.chat);
});

test("Legacy backup replaces card maps without removing unrelated fields",async()=>{
  await api.przywrocPelnyBackup({dane:{czlonkowie:main.czlonkowie,talie:main.talie,posiadane:{},duplikaty:{}}});
  assert.deepEqual((await read(mainRef)).posiadane,{});
  assert.deepEqual((await read(mainRef)).walki,[1]);
  assert.deepEqual(await read(eventRef),event);
});

const runChange={id:1,nazwa:"Test",przed:1,run:2,karty:[{taliaId:"t",karta:"Card",mam:true,dup:true,status:"posiada",nowyDup:false}]};
test("Run advance and card update are atomic",async()=>{
  await api.zapiszKartyHurtem([z],[runChange]);
  const d=await read(mainRef);
  assert.equal(d.czlonkowie[0].krag,2);
  assert.deepEqual(d.duplikaty,{});
  assert.deepEqual((await backups())[0].data().main,main);
});
test("Older or changed run cannot overwrite cards",async()=>{
  const changed={...main,czlonkowie:[{id:1,nazwa:"Test",krag:3}]};
  await setDoc(mainRef,changed);
  await assert.rejects(api.zapiszKartyHurtem([z],[runChange]));
  assert.deepEqual(await read(mainRef),changed);
});
test("Run advance requires full matching collection",async()=>{
  await assert.rejects(api.zapiszKartyHurtem([],[runChange]));
  await assert.rejects(api.zapiszKartyHurtem([z],[{...runChange,karty:[]}]));
  assert.deepEqual(await read(mainRef),main);
});
test("Run-only update preserves event run",async()=>{
  await setDoc(mainRef,{...main,czlonkowie:[{id:1,nazwa:"Test",kragEvent:3}]});
  await api.zapiszKartyHurtem([],[{...runChange,karty:[{...runChange.karty[0],nowyDup:true}]}]);
  assert.deepEqual((await read(mainRef)).czlonkowie,[{id:1,nazwa:"Test",kragEvent:3,krag:2}]);
});
test("Backup failure blocks run and card writes",async()=>{
  const blocked={...main,testBlockBackup:true};
  await setDoc(mainRef,blocked);
  await assert.rejects(api.zapiszKartyHurtem([z],[runChange]));
  assert.deepEqual(await read(mainRef),blocked);
});

const rozpiska={idRozpiski:"r1",wersjaRozpiski:0,data:"2026-01-01T10:00:00Z",typWymiany:"złote",wymiany:[{od:"Test",do:"A",karta:"X",talia:"T"},{od:"Joker",do:"B",karta:"Y",talia:"T"}],potwierdzone:{}};
const ocz={id:"r1",wersja:0};
const seed=()=>setDoc(mainRef,{...main,aktywnaWymiana:rozpiska});
test("Concurrent confirmations and audit entries survive",async()=>{
  await seed();
  assert.deepEqual(await Promise.all([api.ustawPotwierdzenie("Test",true,ocz,"Test"),api.ustawPotwierdzenie("Joker",true,ocz,"Joker")]),[true,true]);
  const w=(await read(mainRef)).aktywnaWymiana;
  assert.deepEqual(w.potwierdzone,{Test:true,Joker:true});
  assert.equal(Object.keys(w.logiPotwierdzen).length,2);
  assert.ok(api.logiRozpiski(w).every(l=>l.czas>0));
});
test("Old schedule cannot be confirmed",async()=>{
  await seed();
  assert.equal(await api.ustawPotwierdzenie("Test",true,{id:"old",wersja:0},"Test"),"brak");
  assert.deepEqual((await read(mainRef)).aktywnaWymiana.potwierdzone,{});
});
test("Replacement resets confirmation and invalidates old version",async()=>{
  await seed();
  assert.equal(await api.ustawPotwierdzenie("Test",true,ocz,"Test"),true);
  assert.equal(await api.ustawWymianyAktywnej(rozpiska.wymiany,"Test",ocz,"admin"),true);
  assert.equal(await api.ustawPotwierdzenie("Test",true,ocz,"Test"),"brak");
  const w=(await read(mainRef)).aktywnaWymiana;
  assert.equal(w.potwierdzone.Test,false);
  assert.equal(w.wersjaRozpiski,1);
  assert.equal(Object.keys(w.logiPotwierdzen).length,2);
});
test("Canonical nick and undo preserve audit",async()=>{
  await seed();
  assert.equal(await api.ustawPotwierdzenie("test",true,ocz,"test"),true);
  assert.equal(await api.ustawPotwierdzenie("Test",false,ocz,"admin"),true);
  const w=(await read(mainRef)).aktywnaWymiana;
  assert.deepEqual(w.potwierdzone,{Test:false});
  assert.deepEqual(Object.values(w.logiPotwierdzen).map(l=>l.typ).sort(),["cofniecie","potwierdzenie"]);
});
test("Closing archives actual server state and audit",async()=>{
  await seed();
  assert.equal(await api.ustawPotwierdzenie("Test",true,ocz,"Test"),true);
  assert.equal(await api.zapiszRozpiske(null,ocz,"admin"),true);
  assert.equal((await read(mainRef)).aktywnaWymiana,null);
  const h=await api.pobierzHistorieWymian();
  assert.equal(h[0].potwierdzone.Test,true);
  assert.equal(h[0].logiPotwierdzen.length,1);
  assert.ok(h[0].logiPotwierdzen[0].czas>0);
});
test("Publishing replaces the whole map without stale flags",async()=>{
  await seed();
  assert.equal(await api.ustawPotwierdzenie("Test",true,ocz,"Test"),true);
  assert.equal(await api.zapiszRozpiske(rozpiska,ocz,"admin"),true);
  const w=(await read(mainRef)).aktywnaWymiana;
  assert.notEqual(w.idRozpiski,"r1");
  assert.deepEqual(w.potwierdzone,{});
  assert.equal(Object.keys(w.logiPotwierdzen).length,1);
  assert.equal((await calendar())[warsawDay()][0].planId,w.idRozpiski);
});

test("Duplicate confirmation across devices writes only one log",async()=>{
  await seed();
  const results=await Promise.all([api.ustawPotwierdzenie("Test",true,ocz,"Test"),api.ustawPotwierdzenie("Test",true,ocz,"Test")]);
  assert.deepEqual(results.sort(),[true,"bez_zmian"].sort());
  const w=(await read(mainRef)).aktywnaWymiana;
  assert.equal(Object.keys(w.logiPotwierdzen).length,1);
  assert.deepEqual(api.brakujaceLogiRozpiski(w),[]);
});
test("Undo and reconfirm are legitimate distinct operations",async()=>{
  await seed();
  assert.equal(await api.ustawPotwierdzenie("Test",true,ocz,"Test"),true);
  assert.equal(await api.ustawPotwierdzenie("Test",false,ocz,"Test"),true);
  assert.equal(await api.ustawPotwierdzenie("Test",false,ocz,"Test"),"bez_zmian");
  assert.equal(await api.ustawPotwierdzenie("Test",true,ocz,"Test"),true);
  assert.equal(Object.keys((await read(mainRef)).aktywnaWymiana.logiPotwierdzen).length,3);
});
test("Legacy confirmation without audit is detected",async()=>{
  await seed();
  await setDoc(mainRef,{...main,aktywnaWymiana:{...rozpiska,potwierdzone:{Test:true},potwierdzoneTs:{Test:123}}});
  assert.deepEqual(api.brakujaceLogiRozpiski((await read(mainRef)).aktywnaWymiana),["Test"]);
});

test("Battle append retries and concurrent distinct uploads are atomic",async()=>{
  const player={nazwa:"Test",obrazenia:12345,tarcze:0,poziom:2607};
  const battle=id=>({id,nazwa:id,gracze:[player]});
  const result=await Promise.all([api.dodajWalkeAtomowo(battle("a"),{testalias:{id:"1",nazwa:"Test"}}),api.dodajWalkeAtomowo(battle("a")),api.dodajWalkeAtomowo(battle("b"))]);
  assert.equal(result.filter(x=>x===true).length,2);
  assert.equal(result.filter(x=>x==="bez_zmian").length,1);
  const d=await read(mainRef);
  assert.equal(d.walki.length,3);
  assert.ok(d.walki.some(w=>w.id==="a")&&d.walki.some(w=>w.id==="b"));
  // A retry can carry an alias only if it was in the winning request.
  assert.equal(await api.dodajWalkeAtomowo(battle("c"),{testalias:{id:"1",nazwa:"Test"}}),true);
  assert.deepEqual((await read(mainRef)).walkiAliasy.testalias,{id:"1",nazwa:"Test"});
});
test("Battle rejects unknown member and duplicate rows",async()=>{
  const g={nazwa:"Test",obrazenia:1,tarcze:0};
  assert.equal(await api.dodajWalkeAtomowo({id:"a",gracze:[{...g,nazwa:"Ghost"}]}),"konflikt");
  assert.equal(await api.dodajWalkeAtomowo({id:"b",gracze:[g,g]}),"konflikt");
  assert.deepEqual((await read(mainRef)).walki,main.walki);
});
test("FORMER MEMBERS: only an explicitly flagged outsider result is saved",async()=>{
  const g={nazwa:"Test",obrazenia:5,tarcze:0},former={nazwa:"Dawny Gracz",obrazenia:7,tarcze:1,bylyCzlonek:true};
  assert.equal(await api.dodajWalkeAtomowo({id:"former",gracze:[g,{...former,obrazenia:-1}]}),"konflikt");
  assert.equal(await api.dodajWalkeAtomowo({id:"former",gracze:[g,{...former,nazwa:"TEST."}]}),"konflikt");
  assert.equal(await api.dodajWalkeAtomowo({id:"former",gracze:[g,former]},{dawnygracz:{id:"99",nazwa:"Dawny Gracz"}}),"konflikt");
  assert.deepEqual((await read(mainRef)).walki,main.walki);
  assert.equal(await api.dodajWalkeAtomowo({id:"former",gracze:[g,former]}),true);
  const d=await read(mainRef);
  assert.deepEqual(d.walki.at(-1).gracze,[g,former]);
  assert.deepEqual(d.czlonkowie,main.czlonkowie);
});
test("LIGA: isolated document, roles, concurrent saves, live view and backup coverage",async()=>{
  const ligaRef=doc(db,"gang","liga"),before=await read(mainRef);
  const wiersze=[["Rywal",2,30],["Family",1,20]].map(([nazwa,kor,pkt],i)=>({poz:i+1,nazwa,kor,pkt,nasz:nazwa==="Family",id:"nowy:"+i}));
  const request={rev:0,numer:57,nazwa:"Test",dywizja:1,dzien:"2026-12-29",koniec:null,ranking:wiersze,mecze:[{dzien:"2026-12-30",godz:"11:00",rywal:"nowy:0",nazwa:"Rywal",wynik:null}]};
  await assert.rejects(api.zapiszLige(request,"czlonek"),/Brak uprawnień/);
  assert.equal((await getDocFromServer(ligaRef)).exists(),false);
  const seen=[];const stop=api.subscribeLiga((d,fresh)=>{if(fresh)seen.push(d.rev);},e=>{throw e;});
  // Two devices save the same first import: exactly one wins, nothing is merged silently.
  const both=await Promise.allSettled([api.zapiszLige(request,"admin"),api.zapiszLige(request,"zastepca")]);
  assert.deepEqual(both.map(r=>r.status).sort(),["fulfilled","rejected"]);assert.match(both.find(r=>r.status==="rejected").reason.message,/Ktoś zmienił Ligę/);
  const saved=await read(ligaRef);assert.equal(saved.rev,1);assert.equal(saved.sezony["57"].mecze["2026-12-30"].rywal,"g1");assert.deepEqual(saved.sezony["57"].tabele["2026-12-29"].w.g2,[2,1,20]);
  await assert.rejects(api.zapiszLige({...request,rev:1,ranking:[{...wiersze[0],kor:null},wiersze[1]]},"admin"));
  assert.equal(await api.zapiszLige({rev:1,sezon:"57",akcja:"polacz",gang:"g1",nazwa:"Ryw"},"admin"),true);
  assert.ok((await read(ligaRef)).sezony["57"].gangi.g1.klucze.includes("ryw"));
  // ZWIAD: the real database accepts the record and refuses a member and a stale device.
  const zwiad={rev:2,numer:57,ranking:[],mecze:[],zwiady:[{gang:"g1",rywal:"g2",nazwaRywala:"Family",wynik:[0,17],moc:2100,krok:1,mocR:43980,krokR:10,dzien:"2026-12-30",gracze:[{m:1,nick:"★Alfa★",lvl:1100,dmg:29360000},{m:2,nick:"Bravo",lvl:1000,dmg:0}]}]};
  await assert.rejects(api.zapiszLige(zwiad,"czlonek"),/Brak uprawnień/);assert.equal(await api.zapiszLige(zwiad,"zastepca"),true);
  await assert.rejects(api.zapiszLige(zwiad,"admin"),/Ktoś zmienił Ligę/);
  const zapisany=(await read(ligaRef)).sezony["57"];assert.equal(zapisany.zwiady.g1["2026-12-30"].g,"★Alfa★\t1100\t29360000\nBravo\t1000\t0");assert.deepEqual(zapisany.tabele,saved.sezony["57"].tabele);
  assert.deepEqual(await read(mainRef),before,"main data and battles are untouched");
  await new Promise(r=>setTimeout(r,200));stop();assert.equal(seen.at(-1),3);
  // Full copy carries the league; restoring brings it back and older copies leave it alone.
  const copy=await api.pobierzPelnyBackup();assert.equal(copy.liga.rev,3);assert.ok(copy.liga.sezony["57"].zwiady.g1);
  await setDoc(ligaRef,{v:1,rev:9,aktywny:null,sezony:{}});
  const {liga,...older}=copy;await api.przywrocPelnyBackup(older);assert.equal((await read(ligaRef)).rev,9);
  await api.przywrocPelnyBackup(copy);assert.deepEqual(await read(ligaRef),liga);
  await setDoc(ligaRef,{v:99,rev:1,aktywny:null,sezony:{}});await assert.rejects(api.zapiszLige({...request,rev:1},"admin"),/nieznany format/);
});
test("Stale history edit does not erase new battle",async()=>{
  await api.dodajWalkeAtomowo({id:"new",gracze:[{nazwa:"Test",obrazenia:1,tarcze:0}]});
  assert.equal(await api.edytujWalkiAtomowo(main.walki,[]),"konflikt");
  assert.equal((await read(mainRef)).walki.length,2);
  const current=(await read(mainRef)).walki;
  assert.equal(await api.edytujWalkiAtomowo(current,[]),true);
  assert.deepEqual((await read(mainRef)).walki,[]);
});


// GANGI seasonal isolation: always local emulator (see module guard above).
const porownanieRef=doc(db,"gang","porownanie");
const indeksSezonow=doc(db,"gang","porownanie_sezony");
const sezonGangow=id=>doc(db,"gang","porownanie_sezon_"+id);
const familyGang={id:"fam",nazwa:"FAMILY",nasz:true,snapshoty:[{data:"2026-11-25",ts:1795564800000,moc:100,gracze:[{m:1,n:"Test",l:100}]}]};
const rivalGang={...familyGang,id:"rival",nazwa:"RIVAL",nasz:false};
test("GANGI first reset archives exact server data, resets common season and isolates legacy writes",async()=>{
  await setDoc(porownanieRef,{gangi:{fam:familyGang,rival:rivalGang}});
  const id=await api.resetSezonAtomowo("legacy","tester");
  assert.deepEqual((await read(sezonGangow("legacy"))).gangi,{fam:familyGang,rival:rivalGang});
  assert.deepEqual((await read(sezonGangow(id))).gangi,{});
  const m=await read(mainRef);
  assert.deepEqual(m.walki,[]);assert.deepEqual(m.archiwumWalk[0].walki,main.walki);
  assert.deepEqual(m.posiadane,{});assert.deepEqual(m.duplikaty,{});assert.deepEqual(m.czlonkowie,main.czlonkowie);
  assert.deepEqual(await read(eventRef),event);
  await setDoc(porownanieRef,{gangi:{fam:{...familyGang,nazwa:"OLD CLIENT"}}});
  assert.deepEqual((await read(sezonGangow("legacy"))).gangi.fam,familyGang);
  assert.deepEqual((await read(sezonGangow(id))).gangi,{});
  assert.equal(await api.zapiszGangPorownanie(familyGang,"legacy",familyGang),false);
  assert.equal(await api.zapiszGangPorownanie(familyGang,id,null),true);
  assert.equal(await api.zapiszGangPorownanie(rivalGang,id,null),true);
  const second=await api.resetSezonAtomowo(id,"tester");
  assert.deepEqual((await read(sezonGangow(id))).gangi,{fam:familyGang,rival:rivalGang});
  assert.deepEqual((await read(sezonGangow(second))).gangi,{});
  assert.deepEqual((await read(indeksSezonow)).historia.map(s=>s.id),[id,"legacy"]);
  await assert.rejects(api.resetSezonAtomowo(id,"tester"));
  await assert.rejects(api.resetSezonAtomowo(second,"tester"));
});
test("LIGA season reset leaves the league document untouched and its archive entry closes the season",async()=>{
  const {resetSezonu,walkiDlaSezonu,sezonyArchiwum}=await import("../src/liga.mjs"),{warsawDay}=await import("../src/calendarEvents.mjs");
  const ligaRef=doc(db,"gang","liga"),dzis=warsawDay(Date.now()),rows=[["Rywal",2,30],["Family",1,20]].map(([nazwa,kor,pkt],i)=>({poz:i+1,nazwa,kor,pkt,nasz:nazwa==="Family",id:"nowy:"+i}));
  await api.zapiszLige({rev:0,numer:57,dzien:dzis,koniec:dzis,ranking:rows,mecze:[]},"admin");const before=await read(ligaRef);
  assert.equal(resetSezonu(before.sezony["57"],(await read(mainRef)).archiwumWalk,warsawDay),null);
  const index=(await read(indeksSezonow))?.aktywny||"legacy";await api.resetSezonAtomowo(index,"tester");
  assert.deepEqual(await read(ligaRef),before);const archive=(await read(mainRef)).archiwumWalk;
  assert.equal(resetSezonu(before.sezony["57"],archive,warsawDay).data,archive.at(-1).data);assert.deepEqual(walkiDlaSezonu(before.sezony["57"],[],archive,warsawDay),main.walki);assert.deepEqual(sezonyArchiwum(before,archive,warsawDay,dzis),["57"]);
  // The next season inherits names and can be answered; the real database accepts every new field.
  await api.zapiszLige({rev:1,numer:58,dzien:dzis,koniec:null,ranking:rows,mecze:[]},"zastepca");await api.zapiszLige({rev:2,sezon:"58",akcja:"nowy_gang",gang:"g1"},"admin");
  const after=await read(ligaRef);assert.deepEqual(after.sezony["57"],before.sezony["57"]);assert.deepEqual([after.aktywny,after.sezony["58"].nowi],["58",["g1"]]);
});
test("GANGI concurrent resets commit at most one transition",async()=>{
  await setDoc(porownanieRef,{gangi:{fam:familyGang}});
  const result=await Promise.allSettled([api.resetSezonAtomowo("legacy","a"),api.resetSezonAtomowo("legacy","b")]);
  assert.equal(result.filter(x=>x.status==="fulfilled").length,1);
  assert.equal((await read(indeksSezonow)).historia.length,1);
  assert.equal((await read(mainRef)).archiwumWalk.length,1);
});
test("GANGI concurrent writes preserve distinct gangs and reject stale edits",async()=>{
  assert.deepEqual(await Promise.all([api.zapiszGangPorownanie(familyGang,"legacy",null),api.zapiszGangPorownanie(rivalGang,"legacy",null)]),[true,true]);
  const edited={...familyGang,nazwa:"FAMILY EDIT"};
  assert.equal(await api.zapiszGangPorownanie(edited,"legacy",familyGang),true);
  assert.equal(await api.usunGangPorownanie("fam","legacy",familyGang),false);
  assert.equal(await api.zapiszGangPorownanie({...rivalGang,nasz:true},"legacy",rivalGang),true);
  const map=(await read(porownanieRef)).gangi;
  assert.equal(map.fam.nasz,false);assert.equal(map.rival.nasz,true);
});
test("GANGI reset preserves exchange audit and rewards; invalid archive index blocks all writes",async()=>{
  await setDoc(mainRef,{...main,talie:[{id:"t",numer:1,nazwa:"old",karty:[],nagroda_amunicja:10,nagroda_amunicja_k5:50}],aktywnaWymiana:{idRozpiski:"test",data:"2026-11-25",wymiany:[{od:"Test"}],potwierdzone:{Test:true}}});
  await setDoc(porownanieRef,{gangi:{fam:familyGang}});
  await setDoc(indeksSezonow,{aktywny:"legacy",historia:"invalid"});
  const przed=await read(mainRef);
  await assert.rejects(api.resetSezonAtomowo("legacy","tester"));
  assert.deepEqual(await read(mainRef),przed);
  assert.deepEqual((await read(porownanieRef)).gangi,{fam:familyGang});
  await setDoc(indeksSezonow,{aktywny:"legacy",historia:[]});
  await api.resetSezonAtomowo("legacy","tester");
  const m=await read(mainRef);
  assert.equal(m.talie[0].nagroda_amunicja_k5,50);assert.equal(m.talie[0].nazwa,"");assert.equal(m.aktywnaWymiana,null);
  assert.equal(JSON.parse((await read(doc(db,"gang","historia"))).historia)[0].idRozpiski,"test");
});

test("GANGI archive permission failure rolls back every reset write",async()=>{
  await setDoc(porownanieRef,{gangi:{fam:{...familyGang,nazwa:"BLOCK_ARCHIVE"}}});
  const przed=await read(mainRef);
  await assert.rejects(api.resetSezonAtomowo("legacy","tester"));
  assert.deepEqual(await read(mainRef),przed);
  assert.equal((await getDocFromServer(indeksSezonow)).exists(),false);
  assert.equal((await getDocFromServer(sezonGangow("legacy"))).exists(),false);
  assert.equal((await read(porownanieRef)).gangi.fam.nazwa,"BLOCK_ARCHIVE");
});
test("GANGI racing save is either archived or rejected, never carried into new season",async()=>{
  await setDoc(porownanieRef,{gangi:{fam:familyGang}});
  const edited={...familyGang,snapshoty:[...familyGang.snapshoty,{...familyGang.snapshoty[0],data:"2026-12-03",ts:1796256000000,moc:110}]};
  const [saved,id]=await Promise.all([api.zapiszGangPorownanie(edited,"legacy",familyGang),api.resetSezonAtomowo("legacy","tester")]);
  assert.deepEqual((await read(sezonGangow("legacy"))).gangi.fam,saved?edited:familyGang);
  assert.deepEqual((await read(sezonGangow(id))).gangi,{});
});
test("GANGI JSON copy exports all seasons and recovery never overwrites active or existing archive",async()=>{
  await setDoc(porownanieRef,{gangi:{fam:familyGang}});
  const id=await api.resetSezonAtomowo("legacy","tester");
  await api.zapiszGangPorownanie(rivalGang,id,null);
  const copy=await api.pobierzKopieGangow();
  assert.equal(copy.typ,"family-gangi");assert.deepEqual(copy.aktualny.gangi,{rival:rivalGang});
  assert.deepEqual(copy.historia[0].gangi,{fam:familyGang});
  assert.equal(await api.przywrocKopieGangowDoHistorii(copy),2);
  assert.equal(await api.przywrocKopieGangowDoHistorii(copy),0);
  const index=await read(indeksSezonow);
  assert.equal(index.aktywny,id);
  assert.equal(index.historia.length,3);
  assert.deepEqual((await read(sezonGangow(id))).gangi,{rival:rivalGang});
  assert.deepEqual((await read(sezonGangow("legacy"))).gangi,{fam:familyGang});
  await assert.rejects(api.przywrocKopieGangowDoHistorii({...copy,historia:[{id:"bad",zakonczono:copy.data,gangi:{broken:{id:"other"}}}]}));
  assert.deepEqual(await read(indeksSezonow),index);
});

test("Combined JSON backup includes exact current and archived GANGI snapshots; imports remain separate",async()=>{
  const old={...familyGang,snapshoty:[...familyGang.snapshoty,{...familyGang.snapshoty[0],data:"2026-11-26",ts:1795651200000,moc:120,gracze:[{m:1,n:"Test",l:120}]}]};
  await setDoc(porownanieRef,{gangi:{fam:old}});
  const id=await api.resetSezonAtomowo("legacy","tester");
  await setDoc(sezonGangow(id),{gangi:{rival:rivalGang}});
  const indexBefore=await read(indeksSezonow),activeBefore=await read(sezonGangow(id)),archiveBefore=await read(sezonGangow("legacy"));
  const backupCount=(await backups()).length;
  const full=JSON.parse(JSON.stringify({wersja:"2.0",data:new Date().toISOString(),...await api.pobierzPelnyBackup()}));
  assert.equal(full.gangi.typ,"family-gangi");assert.equal(full.gangi.wersja,1);
  assert.deepEqual(full.gangi.aktualny,{id,gangi:activeBefore.gangi});
  assert.deepEqual(full.gangi.historia,[{...indexBefore.historia[0],gangi:archiveBefore.gangi}]);
  assert.deepEqual(await read(indeksSezonow),indexBefore);assert.deepEqual(await read(sezonGangow(id)),activeBefore);assert.equal((await backups()).length,backupCount);
  await api.przywrocPelnyBackup(full);
  assert.deepEqual(await read(indeksSezonow),indexBefore);assert.deepEqual(await read(sezonGangow(id)),activeBefore);assert.deepEqual(await read(sezonGangow("legacy")),archiveBefore);
  assert.equal(await api.przywrocKopieGangowDoHistorii(full),2);
  assert.equal(await api.przywrocKopieGangowDoHistorii(full),0);
  assert.deepEqual(await read(sezonGangow(id)),activeBefore);assert.deepEqual(await read(sezonGangow("legacy")),archiveBefore);
});
test("Combined JSON export rejects missing indexed GANGI archive instead of returning a partial copy",async()=>{
  await setDoc(indeksSezonow,{aktywny:"legacy",historia:[{id:"missing",zakonczono:1795564800000,gangow:1}]});
  await assert.rejects(api.pobierzPelnyBackup(),/Niepełne archiwum/);
  assert.equal((await backups()).length,0);
});

test("GANGI backup accepts Unicode gang identifiers produced by name normalization",async()=>{
  const unicode={...rivalGang,id:"東京_abc",nazwa:"東京"};
  await setDoc(porownanieRef,{gangi:{[unicode.id]:unicode}});
  const copy=await api.pobierzKopieGangow();
  assert.equal(await api.przywrocKopieGangowDoHistorii(copy),1);
  const index=await read(indeksSezonow);
  assert.equal(index.aktywny,"legacy");
  assert.deepEqual((await read(sezonGangow(index.historia[0].id))).gangi,{[unicode.id]:unicode});
});

test("Season reset and full backup preserve all five reward fields, including zero and absent optional values",async()=>{
  const talie=[
    {id:"t1",numer:1,nazwa:"Old 1",karty:[{nazwa:"Card"}],nagroda_amunicja:101,nagroda_amunicja_k2:202,nagroda_amunicja_k3:303,nagroda_amunicja_k4:404,nagroda_amunicja_k5:505,nagroda_amunicja_k6:606,nagroda_amunicja_k7:0,nagroda_amunicja_k12:1212},
    {id:"t2",numer:2,nazwa:"Old 2",karty:[{nazwa:"Card2"}],nagroda_amunicja:0,nagroda_amunicja_k2:0,nagroda_amunicja_k3:0,nagroda_amunicja_k4:0,nagroda_amunicja_k5:0},
    {id:"t3",numer:3,nazwa:"Old 3",karty:[],nagroda_amunicja:700,nagroda_amunicja_k4:900}
  ];
  await setDoc(mainRef,{...main,talie});
  const copy=await api.pobierzPelnyBackup();
  assert.deepEqual(copy.main.talie,talie);
  await api.resetSezonAtomowo("legacy","tester");
  const expected=talie.map(t=>({...t,nazwa:"",karty:[]}));
  assert.deepEqual((await read(mainRef)).talie,expected);
  assert.deepEqual((await api.pobierzPelnyBackup()).main.talie,expected);
  assert.deepEqual(await read(eventRef),event);
  await api.przywrocPelnyBackup(copy);
  assert.deepEqual((await read(mainRef)).talie,talie);
});

const slot=(n)=>({id:"slot_"+n,numer:n,nazwa:"",karty:[],nagroda_amunicja:n*100,nagroda_amunicja_k2:n*200,nagroda_amunicja_k3:0,nagroda_amunicja_k4:n*400,nagroda_amunicja_k5:n*500});
const importCards=[{nazwa:"Nowa karta",typ:"złota"},{nazwa:"Inna karta",typ:"diamentowa"}];
const importDeck=(t,extra={})=>({numer:t.numer,nazwa:"Nowa "+t.numer,karty:importCards,id:"new_"+t.numer,oczekiwana:t,...extra});
test("SMART TALIE: fill all 15 reset slots with OCR, preserve IDs and all K1–K5 rewards",async()=>{
  const talie=Array.from({length:15},(_,i)=>({...slot(i+1),nazwa:"Stara "+(i+1),karty:importCards}));
  await setDoc(mainRef,{...main,talie});
  await api.resetSezonAtomowo("legacy","tester");
  const reset=(await read(mainRef)).talie;
  for(const t of reset)await api.zapiszTalieSezonowa(importDeck(t,{noweNagrody:{nagroda_amunicja:999,nagroda_amunicja_k5:999}}));
  assert.deepEqual((await read(mainRef)).talie,reset.map(t=>({...t,nazwa:"Nowa "+t.numer,karty:importCards})));
  assert.deepEqual(await read(eventRef),event);
});
test("SMART TALIE: manual fill preserves zero, missing fields and latest server rewards",async()=>{
  const t={...slot(1),nagroda_amunicja_k4:0};delete t.nagroda_amunicja_k5;
  await setDoc(mainRef,{...main,talie:[{...t,nagroda_amunicja_k2:999}]});
  const result=await api.zapiszTalieSezonowa(importDeck(t,{tryb:"recznie",karty:[],noweNagrody:{nagroda_amunicja_k2:12,nagroda_amunicja_k5:44}}));
  assert.deepEqual(result,{...t,nazwa:"Nowa 1",nagroda_amunicja_k2:999});
  assert.deepEqual((await read(mainRef)).talie,[result]);
});
test("SMART TALIE: absent slot creates new deck; duplicate numbers/names and wrong occupied slots block",async()=>{
  const t=slot(1);await setDoc(mainRef,{...main,talie:[t,{...slot(2),nazwa:"Zajęta",karty:importCards},{...slot(3),id:"dup1"},{...slot(3),id:"dup2"}]});
  const before=await read(mainRef);
  await assert.rejects(api.zapiszTalieSezonowa(importDeck(t,{numer:3,oczekiwana:null})));
  await assert.rejects(api.zapiszTalieSezonowa(importDeck(t,{nazwa:"Zajęta"})));
  await assert.rejects(api.zapiszTalieSezonowa(importDeck(before.talie[1],{nazwa:"Inna",potwierdzono:true})));
  await assert.rejects(api.zapiszTalieSezonowa(importDeck(t,{numer:"1.5"})));
  assert.deepEqual(await read(mainRef),before);
  const added=await api.zapiszTalieSezonowa({numer:"16",nazwa:"Nowa",karty:importCards,id:"new_16",noweNagrody:{nagroda_amunicja:0,nagroda_amunicja_k5:"500"}});
  assert.deepEqual(added,{id:"new_16",numer:16,nazwa:"Nowa",karty:importCards,nagroda_amunicja:0,nagroda_amunicja_k5:500});
  assert.deepEqual((await read(mainRef)).talie,[...before.talie,added]);
});
test("SMART TALIE: concurrent fills of same slot reject stale write; other slots remain intact",async()=>{
  const t=slot(1),u=slot(2);await setDoc(mainRef,{...main,talie:[t,u]});
  const result=await Promise.allSettled([api.zapiszTalieSezonowa(importDeck(t)),api.zapiszTalieSezonowa(importDeck(t,{nazwa:"Konkurent"})),api.zapiszTalieSezonowa(importDeck(u))]);
  assert.equal(result.filter(r=>r.status==="fulfilled").length,2);
  assert.equal(result.filter(r=>r.status==="rejected").length,1);
  const rows=(await read(mainRef)).talie;
  assert.equal(rows.length,2);assert.equal(rows[0].id,t.id);assert.deepEqual(rows[1],{...u,nazwa:"Nowa 2",karty:importCards});
});
test("SMART TALIE: existing same-name OCR requires confirmation and protects collected cards",async()=>{
  const t={...slot(1),nazwa:"Nowa 1",karty:importCards};await setDoc(mainRef,{...main,talie:[t],posiadane:{"1_slot_1_Nowa karta":true}});
  await assert.rejects(api.zapiszTalieSezonowa(importDeck(t)));
  await assert.rejects(api.zapiszTalieSezonowa(importDeck(t,{potwierdzono:true,karty:[{nazwa:"Inna",typ:"złota"}]})));
  assert.deepEqual(await api.zapiszTalieSezonowa(importDeck(t,{potwierdzono:true})),t);
  assert.deepEqual((await read(mainRef)).posiadane,{"1_slot_1_Nowa karta":true});
});

const eventCards=Array.from({length:9},(_,i)=>({nazwa:"Nowa E "+(i+1),typ:"diamentowa"}));
const eventSlot=n=>({id:"event_slot_"+n,numer:n,nazwa:"Stara "+n,karty:eventCards.map(c=>({...c,nazwa:"Stara "+c.nazwa})),nagroda_amunicja:100*n,nagroda_amunicja_k2:0,nagroda_amunicja_k3:300*n});
test("EVENT reset is independent, preserves numbers, IDs, rewards, ordinary season and exchange",async()=>{
 const talie=Array.from({length:7},(_,i)=>({...eventSlot(i+1),nagroda_amunicja_k4:400,nagroda_amunicja_k5:0,nagroda_amunicja_k12:1200}));
 const m={...main,czlonkowie:[{id:1,nazwa:"Test",krag:5,kragEvent:12}],aktywnaWymiana:{typWymiany:"złote",wymiany:[]}};
 await setDoc(mainRef,m);
 await setDoc(eventRef,{talieEvent:talie,posiadaneEvent:{old:true},duplikatyEvent:{old:true},extra:"preserve"});
 const epoch=await api.resetEventAtomowo("legacy",talie);
 const after=await read(eventRef);
 assert.deepEqual(after,{talieEvent:talie.map(t=>({...t,nazwa:"",karty:[]})),posiadaneEvent:{},duplikatyEvent:{},extra:"preserve",eventEpoch:epoch});
 assert.deepEqual(await read(mainRef),{...m,czlonkowie:[{...m.czlonkowie[0],kragEvent:1}]});
 await assert.rejects(api.resetEventAtomowo("legacy",talie));
 await assert.rejects(api.resetEventAtomowo(epoch,after.talieEvent));
 for(const t of after.talieEvent)await api.zapiszTalieSezonowa({numer:t.numer,nazwa:"Nowa "+t.numer,karty:eventCards,id:"new_e_"+t.numer,oczekiwana:t,eventowy:true,oczekiwanyEvent:epoch,noweNagrody:{nagroda_amunicja:999}});
 assert.deepEqual((await read(eventRef)).talieEvent,after.talieEvent.map(t=>({...t,nazwa:"Nowa "+t.numer,karty:eventCards})));
 assert.deepEqual(await read(mainRef),{...m,czlonkowie:[{...m.czlonkowie[0],kragEvent:1}]});
});
test("EVENT reset blocks active event exchange, duplicate numbering and stale structure",async()=>{
 const talie=[eventSlot(1),eventSlot(2)];
 await setDoc(eventRef,{talieEvent:talie,posiadaneEvent:{a:true},duplikatyEvent:{}});
 await setDoc(mainRef,{...main,aktywnaWymiana:{typWymiany:"event"}});
 const before=await read(eventRef);
 await assert.rejects(api.resetEventAtomowo("legacy",talie));
 assert.deepEqual(await read(eventRef),before);
 await setDoc(mainRef,main);
 await assert.rejects(api.resetEventAtomowo("legacy",[talie[0]]));
 await setDoc(eventRef,{...before,talieEvent:[talie[0],{...talie[1],numer:1}]});
 await assert.rejects(api.resetEventAtomowo("legacy",(await read(eventRef)).talieEvent));
 assert.deepEqual(await read(mainRef),main);
});
test("EVENT epoch guards stale imports, old card edits and whole-array saves",async()=>{
 const talie=[eventSlot(1)];
 await setDoc(eventRef,{talieEvent:talie,posiadaneEvent:{},duplikatyEvent:{}});
 const epoch=await api.resetEventAtomowo("legacy",talie),slot=(await read(eventRef)).talieEvent[0];
 const req={numer:1,nazwa:"Nowa",karty:eventCards,id:"new_e",oczekiwana:slot,eventowy:true,oczekiwanyEvent:epoch};
 await assert.rejects(api.zapiszTalieSezonowa({...req,oczekiwanyEvent:"legacy"}));
 await assert.rejects(api.zapiszTalieSezonowa({...req,karty:eventCards.slice(0,8)}));
 await assert.rejects(api.zapiszTalieSezonowa({...req,karty:eventCards.map(c=>({...c,typ:"złota"}))}));
 assert.equal(await api.setEventCardField("posiadaneEvent","old",true,"legacy"),false);
 assert.equal(await api.setEventStructure("talieEvent",talie,"legacy",talie),"konflikt");
 const manual=await api.zapiszTalieSezonowa({...req,tryb:"recznie",karty:[]});
 assert.deepEqual(manual,{...slot,nazwa:"Nowa"});
 assert.equal(await api.setEventStructure("talieEvent",talie,epoch,[slot]),"konflikt");
 assert.deepEqual((await read(eventRef)).talieEvent,[manual]);
});
test("Ordinary season reset still leaves event data and event circles untouched",async()=>{
 const talie=[eventSlot(1)];
 const data={talieEvent:talie,posiadaneEvent:{a:true},duplikatyEvent:{b:true},eventEpoch:"e1"};
 await setDoc(eventRef,data);await setDoc(mainRef,{...main,czlonkowie:[{id:1,nazwa:"Test",krag:4,kragEvent:3}]});
 await api.resetSezonAtomowo("legacy","tester");
 assert.deepEqual(await read(eventRef),data);
 assert.equal((await read(mainRef)).czlonkowie[0].kragEvent,3);
});

test("EVENT reset returns committed snapshot for immediate refresh while preserving existing API",async()=>{
 const talie=[eventSlot(1),eventSlot(2)];
 await setDoc(eventRef,{talieEvent:talie,posiadaneEvent:{a:true},duplikatyEvent:{b:true},extra:"preserved"});
 const confirmed=await api.resetEventAtomowo("legacy",talie,{zwrocDane:true});
 assert.notEqual(confirmed.eventEpoch,"legacy");
 assert.deepEqual(confirmed,await read(eventRef));
 assert.deepEqual(confirmed.talieEvent,talie.map(t=>({...t,nazwa:"",karty:[]})));
 assert.deepEqual(confirmed.posiadaneEvent,{});assert.deepEqual(confirmed.duplikatyEvent,{});
});

test("GANGI alias review persists metadata only in active/archived season and rejects stale record",async()=>{
 const ix=doc(db,"gang","porownanie_sezony"),archive=doc(db,"gang","porownanie_sezon_old"),active=doc(db,"gang","porownanie_sezon_live");
 const g={id:"g",nazwa:"TEST",snapshoty:[{data:"2026-11-01",ts:1793520000000,gracze:[{m:1,n:"MAJSTER",l:100}]},{data:"2026-11-02",ts:1793606400000,gracze:[{m:1,n:"MA⚡STER",l:120}]}]};
 await setDoc(ix,{aktywny:"live",historia:[{id:"old",zakonczono:1793700000000,gangow:1}]});
 await setDoc(archive,{gangi:{g},extra:"preserved"});await setDoc(active,{gangi:{g}});
 assert.equal(await api.zapiszDecyzjeNickow("g","old",true,g,"MAJSTER","MA⚡STER","same"),true);
 const stored=await read(archive);assert.deepEqual(stored.gangi.g.snapshoty,g.snapshoty);assert.equal(stored.extra,"preserved");
 assert.equal(stored.gangi.g.decyzjeNickow[0].typ,"same");assert.deepEqual((await read(active)).gangi.g,g);
 await assert.rejects(api.zapiszDecyzjeNickow("g","old",true,g,"MAJSTER","MA⚡STER","undo"),/zmieniły/);
 await assert.rejects(api.zapiszDecyzjeNickow("g","old",false,stored.gangi.g,"MAJSTER","MA⚡STER","undo"),/Sezon/);
 assert.equal(await api.zapiszDecyzjeNickow("g","old",true,stored.gangi.g,"MAJSTER","MA⚡STER","undo"),true);
 assert.deepEqual((await read(archive)).gangi.g.decyzjeNickow,[]);
 assert.equal(await api.zapiszDecyzjeNickow("g","live",false,g,"MAJSTER","MA⚡STER","different"),true);
 const copy=await api.pobierzKopieGangow();assert.equal(copy.aktualny.gangi.g.decyzjeNickow[0].typ,"different");
});


test("SMART BACKUP keeps the ten newest ordinary copies and their paired events, plus protected and legacy sections",async()=>{
 const backupRef=id=>doc(db,"gang_backupy",id);
 const put=(id,data)=>setDoc(backupRef(id),data);
 const normalIds=Array.from({length:38},(_,i)=>"normal-"+i);
 await Promise.all(normalIds.flatMap((id,i)=>[
  put(id,{timestamp:i+1,powod:"zapis_walki",main,eventBackupId:id+"_event"}),
  put(id+"_event",{timestamp:i+1,kind:"event",event})
 ]));
 await Promise.all([
  put("protected-import",{timestamp:1,powod:"przed_importem_skanu",main,eventBackupId:"protected-import_event"}),
  put("protected-import_event",{timestamp:1,kind:"event",event}),
  put("protected-event-import",{timestamp:1,powod:"przed_importem_skanu_event",main,eventBackupId:"protected-event-import_event"}),
  put("protected-event-import_event",{timestamp:1,kind:"event",event}),
  put("protected-restore",{timestamp:2,powod:"przed_przywracaniem",main,eventBackupId:"protected-restore_event",extraBackupIds:{chat:"protected-chat"}}),
  put("protected-restore_event",{timestamp:2,kind:"event",event}),
  put("protected-chat",{timestamp:2,kind:"event",section:{wiadomosci:[1]}}),
  put("legacy",{timestamp:3,main})
 ]);
 assert.equal(await api.zapiszAutoBackup("zapis_walki"),true);
 const all=(await getDocs(collection(db,"gang_backupy"))).docs;
 const ids=new Set(all.map(d=>d.id));
 for(const id of ["protected-import","protected-import_event","protected-event-import","protected-event-import_event","protected-restore","protected-restore_event","protected-chat"])assert.ok(ids.has(id),id);
 assert.equal(ids.has("legacy"),false);
 const ordinary=all.filter(d=>d.get("kind")!=="event"&&!["przed_importem_skanu","przed_importem_skanu_event","przed_przywracaniem"].includes(d.get("powod")));
 assert.equal(ordinary.length,10);
 for(let i=0;i<38;i++){
  assert.equal(ids.has("normal-"+i),i>=29);
  assert.equal(ids.has("normal-"+i+"_event"),i>=29);
 }
 const created=ordinary.find(d=>!normalIds.includes(d.id));assert.ok(created);
 assert.deepEqual(created.get("main"),main);
 assert.deepEqual(await read(backupRef(created.get("eventBackupId"))),{timestamp:created.get("timestamp"),kind:"event",event});
 assert.deepEqual(await read(mainRef),main);assert.deepEqual(await read(eventRef),event);
});

test("SMART BACKUP safety copy retains every available section and can restore it",async()=>{
 const sections=[["historia",doc(db,"gang","historia"),{historia:"[]"}],["kalendarz",doc(db,"gang","kalendarz"),{eventy:"[]"}],["taktyka",doc(db,"gang_data","taktyka"),{notatki:"safe"}],["chat",doc(db,"gang_data","chat"),{wiadomosci:[1]}]];
 await Promise.all(sections.map(([,ref,data])=>setDoc(ref,data)));
 assert.equal(await api.zapiszAutoBackup("przed_przywracaniem"),true);
 const [snapshot]=await backups();const d=snapshot.data();
 assert.deepEqual(Object.keys(d.extraBackupIds).sort(),["chat","historia","kalendarz","taktyka"]);
 assert.deepEqual(d.main,main);
 for(const [key,ref,data] of sections){
  assert.deepEqual((await read(doc(db,"gang_backupy",d.extraBackupIds[key]))).section,data);
  await setDoc(ref,{changed:true});
 }
 await api.przywrocAutoBackup(snapshot.id);
 for(const [,ref,data] of sections)assert.deepEqual(await read(ref),data);
 const {[MEMBERSHIP_FIELD]:memory,eventImportRestoreRevision:restoreRevision,...restored}=await read(mainRef);assert.deepEqual(restored,main);assert.equal(memory.version,1);assert.deepEqual(memory.approvals,[]);assert.ok(memory.revision);assert.equal(restoreRevision,memory.revision);assert.deepEqual(await read(eventRef),event);
});

test("SMART BACKUP rejects suspicious default members and leaves existing copies untouched",async()=>{
 const old=doc(db,"gang_backupy","protected");
 await setDoc(old,{timestamp:1,powod:"przed_importem_skanu",main});
 await setDoc(mainRef,{...main,czlonkowie:[{id:1,nazwa:"Osoba 1"}]});
 assert.equal(await api.zapiszAutoBackup("zapis_walki"),false);
 const all=await backups();assert.deepEqual(all.map(d=>d.id),["protected"]);
 assert.deepEqual(await read(old),{timestamp:1,powod:"przed_importem_skanu",main});
});

const v4Data=()=>({talie:Array.from({length:15},(_,i)=>({id:'t'+i,numer:i+1,nazwa:'T'+(i+1),nagroda_amunicja:500,karty:Array.from({length:9},(_,j)=>({nazwa:'C'+(j+1),typ:j===8?'diamentowa':'złota'}))})),czlonkowie:[{id:'a',nazwa:'A',krag:1},{id:'b',nazwa:'B',krag:1}],posiadane:{a_t0_C1:true},duplikaty:{a_t0_C1:true},walki:[]});
const v4Request=d=>{const at=Date.now();return {expected:snapshotKey(d),kind:'złote',algorithm:'v4',rows:[{od:'A',do:'B',talia:'T1',karta:'C1'}],seasonId:'legacy',seasonStart:null,signalAt:at,signal:signals(d.czlonkowie,d.walki,null,at)};};
test("V4 atomic publication and simultaneous duplicate rejection",async()=>{
 const data=v4Data();await setDoc(mainRef,data);
 const request=v4Request(data);const results=await Promise.all([api.zapiszRozpiskeV4(request,'admin'),api.zapiszRozpiskeV4(request,'admin')]);
 assert.equal(results.filter(x=>x===true).length,1);const actual=await read(mainRef);
 assert.equal((await calendar())[warsawDay()][0].planId,actual.aktywnaWymiana.idRozpiski);assert.equal(actual.aktywnaWymiana.algorytm,'v4');assert.deepEqual(actual.aktywnaWymiana.wymiany,request.rows);assert.deepEqual(actual.posiadane,data.posiadane);assert.deepEqual(actual.duplikaty,data.duplikaty);assert.equal(actual.aktywnaWymiana.wersjaRozpiski,0);
});
test("Ordinary rounds keep receiver data through publication and closing (V4 and classic)",async()=>{
 const data=v4Data();await setDoc(mainRef,data);
 const expected={v:1,seasonId:'legacy',seasonStart:null,receivers:[{id:'a',nick:'A'},{id:'b',nick:'B'}]};
 assert.equal(await api.zapiszRozpiskeV4(v4Request(data),'admin'),true);
 const first=(await read(mainRef)).aktywnaWymiana;assert.deepEqual(first.fairRound,expected);
 assert.equal(await api.ustawPotwierdzenie('A',true,{id:first.idRozpiski,wersja:0},'admin'),true);
 const classic={data:'2026-01-02T10:00:00Z',typWymiany:'diamentowe',wymiany:[{od:'A',do:'B',talia:'T1',karta:'C9'}]};
 assert.equal(await api.zapiszRozpiske(classic,{id:first.idRozpiski,wersja:0},'admin'),true);
 const second=(await read(mainRef)).aktywnaWymiana;assert.deepEqual(second.fairRound,expected);
 assert.equal(await api.zapiszRozpiske(null,{id:second.idRozpiski,wersja:0},'admin'),true);
 const history=await api.pobierzHistorieWymian();
 assert.deepEqual(history.map(h=>h.fairRound),[expected,expected]);
});

test("COMMAND season controls and ordinary V4 round survive the same season reset",async()=>{
 const data=v4Data();await setDoc(mainRef,data);
 assert.equal(await api.saveWarStrategy({role:'admin',mode:'LVL',region:'asia',expected:null,expectedRestoreRevision:null}),true);
 const first=await read(mainRef);
 assert.equal(await api.zapiszRozpiskeV4(v4Request(first),'admin'),true);
 const active=(await read(mainRef)).aktywnaWymiana;
 const expected={v:1,seasonId:'legacy',seasonStart:null,receivers:[{id:'a',nick:'A'},{id:'b',nick:'B'}]};
 assert.deepEqual(active.fairRound,expected);
 assert.equal(await api.ustawPotwierdzenie('A',true,{id:active.idRozpiski,wersja:0},'admin'),true);
 const before=await read(mainRef);
 assert.equal(await api.saveWarStrategy({role:'admin',region:'europe',expected:before.warStrategyV1,expectedRestoreRevision:null}),true);
 const changed=await read(mainRef);
 assert.deepEqual(changed.aktywnaWymiana,before.aktywnaWymiana);
 assert.deepEqual(changed.warStrategyV1.changes,first.warStrategyV1.changes);
 const next=await api.resetSezonAtomowo('legacy','tester');
 const afterReset=await read(mainRef),history=await api.pobierzHistorieWymian();
 assert.equal(afterReset.aktywnaWymiana,null);
 assert.deepEqual(afterReset.warStrategyV1,{version:1,epoch:next,changes:[],region:'europe'});
 assert.deepEqual(afterReset.archiwumWalk[0].warStrategyV1,changed.warStrategyV1);
 assert.equal(history[0].idRozpiski,active.idRozpiski);
 assert.deepEqual(history[0].fairRound,expected);
 assert.equal(history[0].potwierdzonychCount,1);
});

test("Event round published the classic way gets no ordinary receiver data",async()=>{
 await setDoc(mainRef,v4Data());
 assert.equal(await api.zapiszRozpiske({typWymiany:'event',wymiany:[]},null,'admin'),true);
 assert.equal('fairRound' in (await read(mainRef)).aktywnaWymiana,false);
});

test("V4 stale collection cannot publish or change active data",async()=>{
 const data=v4Data(),request=v4Request(data);const changed={...data,posiadane:{...data.posiadane,b_t0_C1:true}};await setDoc(mainRef,changed);
 assert.notEqual(await api.zapiszRozpiskeV4(request,'admin'),true);assert.deepEqual(await read(mainRef),changed);
});
test("V4 never replaces active exchange",async()=>{
 const data=v4Data(),request=v4Request(data),active={...data,aktywnaWymiana:{idRozpiski:'x',wersjaRozpiski:0,wymiany:[]}};await setDoc(mainRef,active);
 assert.notEqual(await api.zapiszRozpiskeV4(request,'admin'),true);assert.deepEqual(await read(mainRef),active);
});
test("V4 rejects invalid row and changed season",async()=>{
 const data=v4Data();await setDoc(mainRef,data);const request=v4Request(data);
 assert.notEqual(await api.zapiszRozpiskeV4({...request,rows:[{...request.rows[0],karta:'C2'}]},'admin'),true);
 assert.notEqual(await api.zapiszRozpiskeV4({...request,seasonId:'changed'},'admin'),true);assert.deepEqual(await read(mainRef),data);
});


// SMART IMPORT: actual Firestore emulator transaction, never production.
const mainApproval=(f,selection={ids:f.scan.cel_id,confirmedLosses:[]})=>({selection,manifest:mainImportManifest(f.scan,selection)});
const guardedMainImport=(f,a=mainApproval(f))=>api.zapiszSmartImport(f.scan,a.manifest.changes,a.manifest.runs,a);
test("SMART IMPORT adds a duplicate and preserves event",async()=>{const f=fixture();await setDoc(mainRef,f.current);const ch={doc:"zwykla",pole:"duplikaty",klucz:f.key,wart:true,przed:false,kontrola:{osobaId:1,osoba:"Test",taliaId:"t0",karta:"Karta 0",mam:true,dup:false,krag:1}};const a=mainApproval(f),r=await api.zapiszSmartImport(f.scan,[ch],[],a);assert.equal(r.total,1);assert.equal(r.verification.status,"verified");assert.equal((await read(mainRef)).duplikaty[f.key],true);assert.deepEqual(await read(eventRef),event);assert.equal((await backups()).length,1);});
test("SMART IMPORT detects changed unrelated card inside transaction",async()=>{const f=fixture();const changed={...f.current,posiadane:{...f.current.posiadane,"1_t1_Karta 3":true}};await setDoc(mainRef,changed);const ch={doc:"zwykla",pole:"duplikaty",klucz:f.key,wart:true,przed:false,kontrola:{osobaId:1,osoba:"Test",taliaId:"t0",karta:"Karta 0",mam:true,dup:false,krag:1}};await assert.rejects(api.zapiszSmartImport(f.scan,[ch],[],mainApproval(f)),/Kolekcja zmieniła/);assert.deepEqual(await read(mainRef),changed);assert.equal((await backups()).length,0);});

test("EVENT new high-circle rewards persist without changing ordinary data",async()=>{
 const before={...main,czlonkowie:[{id:1,nazwa:"Test",krag:7,kragEvent:5}]};
 await setDoc(mainRef,before);await setDoc(eventRef,{talieEvent:[],posiadaneEvent:{},duplikatyEvent:{},eventEpoch:"e-high"});
 const req={numer:1,nazwa:"High",karty:eventCards,id:"high",eventowy:true,oczekiwanyEvent:"e-high",noweNagrody:{nagroda_amunicja:500,nagroda_amunicja_k4:400,nagroda_amunicja_k5:0,nagroda_amunicja_k12:"1200"}};
 const result=await api.zapiszTalieSezonowa(req);
 assert.equal(result.nagroda_amunicja_k4,400);assert.equal(result.nagroda_amunicja_k5,0);assert.equal(result.nagroda_amunicja_k12,1200);assert.deepEqual((await read(eventRef)).talieEvent,[result]);assert.deepEqual(await read(mainRef),before);
 await assert.rejects(api.zapiszTalieSezonowa({...req,numer:2,id:"bad",nazwa:"Bad",noweNagrody:{nagroda_amunicja_k12:-1}}));
 assert.deepEqual((await read(eventRef)).talieEvent,[result]);
});

test("Regression reproduction: own preceding attendance edit makes stale full history conflict",async()=>{
  const battle={id:"attendance-fixture",gracze:[{nazwa:"A",bylNaWalce:null},{nazwa:"B",bylNaWalce:null}]};
  const before=[battle];
  await setDoc(mainRef,{...main,walki:before});
  const change=name=>before.map(w=>({...w,gracze:w.gracze.map(g=>g.nazwa===name?{...g,bylNaWalce:true}:g)}));
  assert.equal(await api.edytujWalkiAtomowo(before,change("A")),true);
  assert.equal(await api.edytujWalkiAtomowo(before,change("B")),"konflikt");
  assert.deepEqual((await read(mainRef)).walki[0].gracze.map(g=>g.bylNaWalce),[true,null]);
});

test("Attendance transactions merge distinct players and preserve concurrent fields",async()=>{
  const battle={id:"attendance",data:"fixture",gracze:[{nazwa:"A",bylNaWalce:null,poziom:100,statusAktywnosci:"mozliwa"},{nazwa:"B",bylNaWalce:null,obrazenia:30}]};
  await setDoc(mainRef,{...main,walki:[battle]});
  const p=(nick,expected,value)=>({walkaId:"attendance",graczNazwa:nick,dataWalki:"fixture",expected,value});
  const results=await Promise.all([api.zapiszObecnoscAtomowo([p("A",null,true)]),api.zapiszObecnoscAtomowo([p("B",null,false)])]);
  assert.deepEqual(results,["ok","ok"]);
  const d=await read(mainRef);
  assert.deepEqual(d.walki,[{...battle,gracze:[{...battle.gracze[0],bylNaWalce:true},{...battle.gracze[1],bylNaWalce:false}]}]);
  assert.deepEqual(d.posiadane,main.posiadane);
  assert.equal(await api.zapiszObecnoscAtomowo([p("A",null,false),p("B",false,"U")]),"konflikt");
  assert.deepEqual(await read(mainRef),d);
  assert.equal(await api.zapiszObecnoscAtomowo([p("A",null,true)]),"ok");
  await setDoc(mainRef,{...d,walki:[]});
  assert.equal(await api.zapiszObecnoscAtomowo([p("A",true,false)]),"konflikt");
  assert.deepEqual((await read(mainRef)).walki,[]);
});

test("New battle persists automatically derived attendance; history and manual corrections remain independent",async()=>{
 const code=await readFile(new URL("../src/walkiQuality.js",import.meta.url),"utf8");
 const {dolaczAktywnosc,przygotujGraczaDoZapisu}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
 const roster=[{id:1,nazwa:"A"},{id:2,nazwa:"B"},{id:3,nazwa:"C"}];
 const historical={id:"old",data:"old",gracze:[{nazwa:"A",bylNaWalce:"U",statusAktywnosci:"mozliwa"}]};
 await setDoc(mainRef,{...main,czlonkowie:roster,walki:[historical]});
 const rank=roster.map(g=>({nazwa:g.nazwa,obrazenia:1,tarcze:0}));
 const rows=dolaczAktywnosc(rank,[{nazwa:"A",minutTemu:218},{nazwa:"B",minutTemu:219}],188).map(g=>przygotujGraczaDoZapisu(g,true));
 const battle={id:"auto",data:"new",gracze:rows,wersjaAktywnosci:2,opoznienieAktywnosci:188};
 assert.equal(await api.dodajWalkeAtomowo(battle),true);
 assert.equal(await api.dodajWalkeAtomowo(battle),"bez_zmian");
 assert.deepEqual((await read(mainRef)).walki,[historical,battle]);
 assert.equal(await api.zapiszObecnoscAtomowo([{walkaId:"auto",dataWalki:"new",graczNazwa:"A",expected:true,value:"U"},{walkaId:"auto",dataWalki:"new",graczNazwa:"B",expected:false,value:true}]),"ok");
 const saved=(await read(mainRef)).walki;
 assert.deepEqual(saved[0],historical);
 assert.deepEqual(saved[1].gracze.map(g=>g.bylNaWalce),["U",true,null]);
 assert.deepEqual(saved[1].gracze.map(g=>g.statusAktywnosci),["mozliwa","brak_oznak","brak_danych"]);
});

test("Intelligence reads existing listeners and rejects invalid or pending history metadata",{timeout:25000},async()=>{
 const hist=doc(db,"gang","historia");
 const observe=(subscribe,predicate)=>{
  let off=()=>{},timer;
  const promise=new Promise((resolve,reject)=>{
   timer=setTimeout(()=>{off();reject(Error("Timed out waiting for snapshot"));},6000);
   off=subscribe((value,meta)=>{if(predicate(value,meta)){clearTimeout(timer);off();resolve({value,meta});}},()=>{clearTimeout(timer);off();reject(Error("Unavailable snapshot"));});
  });return promise;
 };
 const g=await observe(api.subscribeGangData,(v,m)=>m?.ready===true);assert.deepEqual(g.value.czlonkowie,main.czlonkowie);
 await setDoc(hist,{historia:"not-json"});
 const bad=await observe(api.subscribeHistoria,(v,m)=>m?.ready===false);assert.deepEqual(bad.value,[]);
 await setDoc(hist,{historia:JSON.stringify([{id:1}])});
 const ok=await observe(api.subscribeHistoria,(v,m)=>m?.ready===true);
 assert.deepEqual(ok.value,[{id:1}]);
 let pending;
 try{
  await disableNetwork(db);
  pending=setDoc(hist,{historia:JSON.stringify([{id:2}])});
  const offline=await observe(api.subscribeHistoria,(v,m)=>m?.ready===false&&v[0]?.id===2);
  assert.equal(offline.meta.ready,false);
 }finally{await enableNetwork(db);if(pending)await pending;}
 const fresh=await observe(api.subscribeHistoria,(v,m)=>m?.ready===true&&v[0]?.id===2);
 assert.deepEqual(fresh.value,[{id:2}]);
});


test("GANGI CLASSIC starts empty and remains independent across saves, deletes, copies and both season resets",async()=>{
 const C=api.gangiClassicStorage;
 const modernDoc=doc(db,"gang","porownanie"),classicDoc=doc(db,"gang","porownanie_classic");
 const modernIndex=doc(db,"gang","porownanie_sezony"),classicIndex=doc(db,"gang","porownanie_classic_sezony");
 const g=(power)=>({id:"same",nazwa:"Testowy",nasz:true,snapshoty:[{data:"2026-12-01",ts:1796083200000,moc:power,gracze:[{m:1,n:"Test",l:power}]}]});
 const modern=g(100),classic=g(150),edited=g(180);
 assert.equal(await api.zapiszGangPorownanie(modern,"legacy",null),true);
 assert.deepEqual((await C.export()).aktualny.gangi,{});
 assert.equal((await getDocFromServer(classicDoc)).exists(),false);
 assert.equal(await C.save(classic,"legacy",null),true);
 assert.deepEqual(await read(modernDoc),{gangi:{same:modern}});
 assert.equal(await C.save(edited,"legacy",classic),true);
 assert.equal(await C.save(classic,"legacy",classic),false);
 assert.deepEqual(await read(classicDoc),{gangi:{same:edited}});
 assert.equal(await api.zapiszGangPorownanie(g(120),"legacy",modern),true);
 assert.deepEqual(await read(classicDoc),{gangi:{same:edited}});
 const copyC=await C.export(),copyM=await api.pobierzKopieGangow();
 assert.equal(copyC.typ,"family-gangi-classic");assert.equal(copyM.typ,"family-gangi");
 await assert.rejects(C.import(copyM));await assert.rejects(C.import({wersja:"2.0",gangi:copyM}));await assert.rejects(api.przywrocKopieGangowDoHistorii(copyC));
 assert.equal((await getDocFromServer(classicIndex)).exists(),false);
 assert.equal(await C.import(copyC),1);assert.equal(await C.import(copyC),0);
 assert.equal((await api.pobierzKopieGangow()).historia.length,0);
 const oldClassic=await C.export();
 const newModern=await api.resetSezonAtomowo("legacy","tester");
 assert.equal((await api.pobierzKopieGangow()).aktualny.id,newModern);
 const afterModern=await C.export();assert.deepEqual(afterModern.aktualny,oldClassic.aktualny);assert.deepEqual(afterModern.historia,oldClassic.historia);
 const modernBefore=await read(modernIndex),mainBefore=await read(mainRef);
 const classicNext=await C.reset("legacy");
 assert.notEqual(classicNext,newModern);assert.deepEqual(await read(modernIndex),modernBefore);assert.deepEqual(await read(mainRef),mainBefore);
 const classicAfter=await C.export();assert.deepEqual(classicAfter.aktualny.gangi,{});assert.equal(classicAfter.historia.length,2);
 await assert.rejects(C.reset("legacy"));assert.equal(await C.save(classic,"legacy",null),false);
 assert.equal(await C.save(classic,classicNext,null),true);assert.equal(await C.remove("same",classicNext,classic),true);
 assert.deepEqual((await C.export()).aktualny.gangi,{});
 assert.deepEqual((await api.pobierzKopieGangow()).aktualny.gangi,{});
 assert.equal((await api.pobierzPelnyBackup()).gangi.typ,"family-gangi");
});

const membershipSeasonStart=Date.now()-8*86400000;
const membershipSeason=doc(db,'gang','porownanie_sezony');
const membershipSource=(seasonId='membership-season')=>({seasonId,seasonStart:membershipSeasonStart,now:Date.now(),walki:[],ready:true});
const membershipRequest=(d,action='confirm',memberIds=['1'])=>({action,memberIds,since:membershipSeasonStart,expected:membershipExpectation(d),seasonId:'membership-season',seasonStart:membershipSeasonStart});
async function membershipSeed(){
 const d={...main,czlonkowie:[{id:1,nazwa:'Alpha'},{id:2,nazwa:'Beta'}],walki:[]};
 await setDoc(mainRef,d);await setDoc(membershipSeason,{aktywny:'membership-season',rozpoczeto:membershipSeasonStart,historia:[]});
 await setDoc(doc(db,'gang','porownanie_sezon_membership-season'),{gangi:{}});
 return d;
}
test('MEMBERSHIP transaction persists across fresh server reads, revokes and preserves all unrelated fields',async()=>{
 const d=await membershipSeed();assert.equal(await api.zapiszCzlonkostwoEvent(membershipRequest(d,'confirm',['1','2'])),true);
 const saved=await read(mainRef),{[MEMBERSHIP_FIELD]:memory,...other}=saved;assert.deepEqual(other,d);assert.equal(memory.approvals.length,2);
 assert.deepEqual(readMembership(saved,membershipSource()).map(a=>a.memberId),['1','2']);
 assert.equal(await api.zapiszCzlonkostwoEvent(membershipRequest(saved,'revoke',['1'])),true);
 const next=await read(mainRef);assert.deepEqual(readMembership(next,membershipSource()).map(a=>a.memberId),['2']);
 assert.equal(await api.zapiszCzlonkostwoEvent(membershipRequest(next,'clear',[])),true);assert.deepEqual(readMembership(await read(mainRef),membershipSource()),[]);
});
test('MEMBERSHIP concurrent confirmations from same snapshot never overwrite each other silently',async()=>{
 const d=await membershipSeed();const results=await Promise.allSettled([api.zapiszCzlonkostwoEvent(membershipRequest(d,'confirm',['1'])),api.zapiszCzlonkostwoEvent(membershipRequest(d,'confirm',['2']))]);
 assert.equal(results.filter(r=>r.status==='fulfilled'&&r.value===true).length,1);assert.equal(results.filter(r=>r.status==='rejected').length,1);assert.equal(readMembership(await read(mainRef),membershipSource()).length,1);
});
test('MEMBERSHIP roster edits preserve circles/reorder, revoke rename/removal and reject stale edits',async()=>{
 const d=await membershipSeed();await api.zapiszCzlonkostwoEvent(membershipRequest(d,'confirm',['1','2']));let state=await read(mainRef);
 const original=state.czlonkowie;const circles=original.slice().reverse().map(p=>({...p,krag:2,kragEvent:3}));
 assert.equal(await api.setStructure('czlonkowie',circles,membershipExpectation(state)),true);
 const newer=await read(mainRef);assert.deepEqual(newer[MEMBERSHIP_FIELD],state[MEMBERSHIP_FIELD]);
 assert.equal(await api.setStructure('czlonkowie',original,membershipExpectation(state)),'konflikt');
 assert.equal(await api.setStructure('czlonkowie',circles.map(p=>p.id===1?{...p,nazwa:'Changed'}:p),membershipExpectation(newer)),true);
 state=await read(mainRef);assert.deepEqual(readMembership(state,membershipSource()).map(a=>a.memberId),['2']);
 assert.equal(await api.setStructure('czlonkowie',original,membershipExpectation(state)),true);
 state=await read(mainRef);assert.deepEqual(readMembership(state,membershipSource()).map(a=>a.memberId),['2']);
 assert.equal(await api.setStructure('czlonkowie',original.filter(p=>p.id!==2),membershipExpectation(state)),true);
 state=await read(mainRef);assert.equal(await api.setStructure('czlonkowie',original,membershipExpectation(state)),true);
 assert.deepEqual(readMembership(await read(mainRef),membershipSource()),[]);
});
test('MEMBERSHIP full, legacy and automatic restore invalidate imported approvals and stale pre-restore requests',async()=>{
 const d=await membershipSeed();await api.zapiszCzlonkostwoEvent(membershipRequest(d));const saved=await read(mainRef);
 assert.equal(await api.zapiszAutoBackup('przed_przywracaniem'),true);const old=(await backups())[0].id;
 for(const restore of [()=>api.przywrocPelnyBackup({main:saved}),()=>api.przywrocPelnyBackup({dane:saved}),()=>api.przywrocAutoBackup(old)]){
  const before=await read(mainRef);await restore();const after=await read(mainRef);
  assert.notEqual(after[MEMBERSHIP_FIELD].revision,before[MEMBERSHIP_FIELD].revision);assert.deepEqual(after[MEMBERSHIP_FIELD].approvals,[]);
  await assert.rejects(api.zapiszCzlonkostwoEvent(membershipRequest(before)));
 }
});
test('MEMBERSHIP restore before first confirmation rejects a stale request even for identical roster',async()=>{
 const d=await membershipSeed();const stale=membershipRequest(d);await api.przywrocPelnyBackup({main:d});
 await assert.rejects(api.zapiszCzlonkostwoEvent(stale));assert.deepEqual(readMembership(await read(mainRef),membershipSource()),[]);
});
test('MEMBERSHIP new season clears confirmations, stale season request rejected and event/circle changes preserve',async()=>{
 const d=await membershipSeed();await api.zapiszCzlonkostwoEvent(membershipRequest(d));const saved=await read(mainRef);
 // Ordinary unrelated structural writes do not mutate membership metadata.
 assert.equal(await api.setStructure('talie',d.talie),true);assert.deepEqual((await read(mainRef))[MEMBERSHIP_FIELD],saved[MEMBERSHIP_FIELD]);
 const nextSeason=await api.resetSezonAtomowo('membership-season','tester');assert.notEqual(nextSeason,'membership-season');assert.deepEqual((await read(mainRef))[MEMBERSHIP_FIELD].approvals,[]);
 await assert.rejects(api.zapiszCzlonkostwoEvent(membershipRequest(await read(mainRef))));
});
test('MEMBERSHIP stale initialization cannot overwrite existing roster and memory; absent season cannot confirm',async()=>{
 const d=await membershipSeed();await api.zapiszCzlonkostwoEvent(membershipRequest(d));const saved=await read(mainRef);assert.equal(await api.saveGangData(main),false);assert.deepEqual(await read(mainRef),saved);
 await setDoc(membershipSeason,{aktywny:'legacy',historia:[]});await assert.rejects(api.zapiszCzlonkostwoEvent(membershipRequest(saved)));
});

test('MEMBERSHIP concurrent restore and confirmation ends without resurrected approvals',async()=>{
 const d=await membershipSeed();
 const result=await Promise.allSettled([api.zapiszCzlonkostwoEvent(membershipRequest(d)),api.przywrocPelnyBackup({main:d})]);
 assert.equal(result[1].status,'fulfilled');const restored=await read(mainRef);
 assert.deepEqual(restored[MEMBERSHIP_FIELD].approvals,[]);assert.deepEqual(restored.czlonkowie,d.czlonkowie);
});
test('MEMBERSHIP event reset preserves confirmed periods and existing ordinary circle',async()=>{
 const d=await membershipSeed(),members=d.czlonkowie.map(p=>({...p,krag:2,kragEvent:3}));await setDoc(mainRef,{...d,czlonkowie:members});
 const before=await read(mainRef);await api.zapiszCzlonkostwoEvent(membershipRequest(before));const saved=await read(mainRef);
 const talie=Array.from({length:7},(_,i)=>eventSlot(i+1));await setDoc(eventRef,{talieEvent:talie,posiadaneEvent:{old:true},duplikatyEvent:{}});
 await api.resetEventAtomowo('legacy',talie);const after=await read(mainRef);
 assert.deepEqual(after[MEMBERSHIP_FIELD],saved[MEMBERSHIP_FIELD]);assert.deepEqual(after.czlonkowie,members.map(p=>({...p,kragEvent:1})));
 assert.deepEqual(readMembership(after,membershipSource()).map(a=>a.memberId),['1']);
});
test('MEMBERSHIP offline transaction is not queued as successful and fresh read remains unchanged',async()=>{
 const d=await membershipSeed(),request=membershipRequest(d);
 const seasonBefore=await read(membershipSeason),eventBefore=await read(eventRef);
 assert.deepEqual(await read(mainRef),d); // Warm cache must not authorize the write.
 try{
  await disableNetwork(db);
  await assert.rejects(getDocFromServer(mainRef));
  await assert.rejects(api.zapiszCzlonkostwoEvent(request),/Brak potwierdzonego połączenia z serwerem/);
 }finally{await enableNetwork(db);}
 assert.deepEqual(await read(mainRef),d);
 assert.deepEqual(await read(membershipSeason),seasonBefore);
 assert.deepEqual(await read(eventRef),eventBefore);
 // No write has been queued: a new explicit request is required.
 assert.equal(await api.zapiszCzlonkostwoEvent(request),true);
 assert.deepEqual(readMembership(await read(mainRef),membershipSource()).map(a=>a.memberId),['1']);
});
test('MEMBERSHIP offline revoke and clear reject without erasing persisted approvals; explicit retry works',async()=>{
 const d=await membershipSeed();
 await api.zapiszCzlonkostwoEvent(membershipRequest(d,'confirm',['1','2']));
 const saved=await read(mainRef),seasonBefore=await read(membershipSeason),eventBefore=await read(eventRef);
 const revoke=membershipRequest(saved,'revoke',['1']),clear=membershipRequest(saved,'clear',[]);
 try{
  await disableNetwork(db);
  await assert.rejects(api.zapiszCzlonkostwoEvent(revoke),/Brak potwierdzonego połączenia z serwerem/);
  await assert.rejects(api.zapiszCzlonkostwoEvent(clear),/Brak potwierdzonego połączenia z serwerem/);
 }finally{await enableNetwork(db);}
 assert.deepEqual(await read(mainRef),saved);
 assert.deepEqual(await read(membershipSeason),seasonBefore);
 assert.deepEqual(await read(eventRef),eventBefore);
 assert.equal(await api.zapiszCzlonkostwoEvent(revoke),true);
 const next=await read(mainRef);assert.deepEqual(readMembership(next,membershipSource()).map(a=>a.memberId),['2']);
 await assert.rejects(api.zapiszCzlonkostwoEvent(clear),/zmieniły/);
 assert.equal(await api.zapiszCzlonkostwoEvent(membershipRequest(next,'clear',[])),true);
 assert.deepEqual(readMembership(await read(mainRef),membershipSource()),[]);
});

async function eventPublicationSeed(){
 const d=demoFixture(),now=Date.now(),season={seasonId:'publication-season',seasonStart:now-8*86400000};
 const walki=d.walki.map(w=>({...w,data:new Date(Date.parse(w.data)-d.seasonStart+season.seasonStart).toISOString()}));
 const mainData={...main,czlonkowie:d.members,walki,aktywnaWymiana:null};
 await setDoc(mainRef,mainData);await setDoc(eventRef,d.eventData);
 await setDoc(membershipSeason,{aktywny:season.seasonId,rozpoczeto:season.seasonStart,historia:[]});
 const filters={lastRound:false,receiverIds:d.members.map(p=>p.id),donorIds:d.members.map(p=>p.id),activeDeckIds:d.eventData.talieEvent.map(t=>t.id),receiveLimits:{}};
 const build=async()=>{
  const m=await read(mainRef),e=await read(eventRef),at=Date.now(),source={...season,now:at,walki:m.walki,ready:true};
  const {data}=prepareEventCollections({gangData:m,eventData:e});
  const p=prepareEventPreview({...data,...filters,continuity:{source,approvals:readMembership(m,source)}});
  return makeEventPublicationRequest({main:m,event:e,season,signalAt:at,filters,previewInput:p.input,rows:solveEventV4(p.input).rows,ready:true});
 };
 return {mainData,eventData:d.eventData,season,build};
}
test('EVENT V4 publication atomic: stable rows, audit, no card consumption, legacy operations blocked',async()=>{
 const x=await eventPublicationSeed(),r=await x.build();
 assert.equal(await api.zapiszRozpiskeEventV4(r,'tester'),true);
 const saved=await read(mainRef),w=saved.aktywnaWymiana;
 assert.equal((await calendar())[warsawDay()][0].typ,'event_wymiana');assert.equal((await calendar())[warsawDay()][0].planId,w.idRozpiski);assert.equal(w.eventV4Schema,1);assert.equal(w.eventEpoch,x.eventData.eventEpoch);assert.equal(w.typWymiany,'event');assert.equal(w.wersjaRozpiski,0);assert.ok(w.idRozpiski);
 assert.deepEqual(w.potwierdzone,{});assert.equal(Object.values(w.logiPotwierdzen)[0].typ,'publikacja');
 assert.deepEqual(w.wymiany.map(v=>[v.donorId,v.receiverId,v.deckId,v.karta]),r.rows.map(v=>[v.donorId,v.receiverId,v.deckId,v.card]));
 assert.deepEqual({...saved,aktywnaWymiana:null},x.mainData);assert.deepEqual(await read(eventRef),x.eventData);
 const ocz={id:w.idRozpiski,wersja:0};
 assert.equal(await api.ustawPotwierdzenie(w.wymiany[0].od,true,ocz,'tester'),'brak');
 assert.equal(await api.ustawWymianyAktywnej([],null,ocz,'tester'),'brak');
 assert.equal(await api.zapiszRozpiske(null,ocz,'tester'),'brak');
 assert.equal(await api.zapiszRozpiske({wymiany:[]},ocz,'tester'),'brak');
 assert.equal(await api.setStructure('aktywnaWymiana',null),'brak');
 await assert.rejects(api.zapiszRozpiskeEventV4(r,'tester'),/Aktywna rozpiska/);
 assert.deepEqual(await read(mainRef),saved);assert.deepEqual(await read(eventRef),x.eventData);
});
test('EVENT V4 publication concurrent requests cannot replace or duplicate active plan',async()=>{
 const x=await eventPublicationSeed(),r=await x.build();
 const results=await Promise.allSettled([api.zapiszRozpiskeEventV4(r,'a'),api.zapiszRozpiskeEventV4(r,'b')]);
 assert.equal(results.filter(v=>v.status==='fulfilled'&&v.value===true).length,1);assert.equal(results.filter(v=>v.status==='rejected').length,1);
 assert.equal((await read(mainRef)).aktywnaWymiana.wymiany.length,r.rows.length);assert.deepEqual(await read(eventRef),x.eventData);
});
test('EVENT V4 publication rejects changes to event epoch, ownership, dupes, roster, circle, season and memory',async()=>{
 for(const patch of [
  async x=>setDoc(eventRef,{...x.eventData,eventEpoch:'next'}),
  async x=>setDoc(eventRef,{...x.eventData,posiadaneEvent:{...x.eventData.posiadaneEvent,'P1_T1_Karta 1':true}}),
  async x=>setDoc(eventRef,{...x.eventData,duplikatyEvent:{...x.eventData.duplikatyEvent,'P5_T1_Karta 1':false}}),
  async x=>setDoc(mainRef,{...x.mainData,czlonkowie:x.mainData.czlonkowie.map(p=>p.id==='P1'?{...p,nazwa:'NEW'}:p)}),
  async x=>setDoc(mainRef,{...x.mainData,czlonkowie:x.mainData.czlonkowie.map(p=>p.id==='P1'?{...p,kragEvent:2}:p)}),
  async x=>setDoc(membershipSeason,{aktywny:'changed',rozpoczeto:x.season.seasonStart,historia:[]}),
  async x=>setDoc(mainRef,{...x.mainData,eventMembershipV1:{version:1,revision:'other'}})
 ]){
  const x=await eventPublicationSeed(),r=await x.build();await patch(x);
  const m=await read(mainRef),e=await read(eventRef),s=await read(membershipSeason);
  await assert.rejects(api.zapiszRozpiskeEventV4(r,'tester'));
  assert.deepEqual(await read(mainRef),m);assert.deepEqual(await read(eventRef),e);assert.deepEqual(await read(membershipSeason),s);
 }
});
test('EVENT V4 publication rejects changed approved WALK evidence, leaves ordinary active round untouched',async()=>{
 const x=await eventPublicationSeed(),m=await read(mainRef);
 await api.zapiszCzlonkostwoEvent({action:'confirm',memberIds:['P2','P3'],since:x.season.seasonStart,expected:membershipExpectation(m),...x.season});
 const r=await x.build(),before=await read(mainRef);const walki=before.walki.map((w,i)=>i===0?{...w,gracze:w.gracze.map(g=>g.nazwa==='TEST 2'?{...g,poziomAkt:g.poziomAkt+1}:g)}:w);
 await setDoc(mainRef,{...before,walki});await assert.rejects(api.zapiszRozpiskeEventV4(r,'tester'),/zmieniły/);
 const active={typWymiany:'złote',wymiany:[],potwierdzone:{},idRozpiski:'legacy-round',wersjaRozpiski:0};
 await setDoc(mainRef,{...before,aktywnaWymiana:active});await assert.rejects(api.zapiszRozpiskeEventV4(r,'tester'),/Aktywna rozpiska/);
 assert.deepEqual((await read(mainRef)).aktywnaWymiana,active);assert.deepEqual(await read(eventRef),x.eventData);
});
test('EVENT V4 publication offline and invalid rows never write; explicit fresh retry succeeds',async()=>{
 const x=await eventPublicationSeed(),r=await x.build();
 await assert.rejects(api.zapiszRozpiskeEventV4({...r,rows:[r.rows[0],r.rows[0]]},'tester'));
 await assert.rejects(api.zapiszRozpiskeEventV4({...r,signalAt:Date.now()-121000},'tester'),/nieaktualny/);
 try{await disableNetwork(db);await assert.rejects(api.zapiszRozpiskeEventV4(r,'tester'),/połączenia/);}finally{await enableNetwork(db);}
 assert.deepEqual(await read(mainRef),x.mainData);assert.deepEqual(await read(eventRef),x.eventData);
 assert.equal(await api.zapiszRozpiskeEventV4(await x.build(),'tester'),true);
});

const lifeAdmin={login:'tester',rola:'admin'};
async function lifecycleSeed(){
 const x=await eventPublicationSeed(),r=await x.build();await api.zapiszRozpiskeEventV4(r,'tester');return x;
}
const active=async()=> (await read(mainRef)).aktywnaWymiana;
const lifeReq=(w,action='confirm',rowId=w.wymiany[0].rowId)=>({id:w.idRozpiski,revision:w.wersjaRozpiski,action,rowId});
const receiverKey=r=>r.receiverId+'_'+r.deckId+'_'+r.karta;
test('EVENT V4 lifecycle atomically confirms receiver ownership and audit, preserves donor dupes, four-card group and idempotence',async()=>{
 const x=await lifecycleSeed(),initial=await active(),rows=initial.wymiany.filter(r=>r.receiverId==='P1');assert.equal(rows.length,4);
 for(const row of rows){
  const w=await active(),request=lifeReq(w,'confirm',row.rowId),actor={login:row.od,rola:'czlonek'};
  assert.equal(await api.zmienRozpiskeEventV4(request,actor),true);
  const next=await active(),e=await read(eventRef);assert.equal(next.wersjaRozpiski,w.wersjaRozpiski+1);assert.equal(next.potwierdzone[row.od],true);assert.ok(next.potwierdzoneTs[row.od]);assert.equal(e.posiadaneEvent[receiverKey(row)],true);assert.deepEqual(e.duplikatyEvent,x.eventData.duplikatyEvent);
  assert.equal(await api.zmienRozpiskeEventV4(lifeReq(next,'confirm',row.rowId),actor),'bez_zmian');assert.deepEqual(await active(),next);
  await assert.rejects(api.zmienRozpiskeEventV4(request,actor),/zmieniła/);
 }
 assert.equal(Object.keys((await active()).potwierdzone).length,4);
 assert.equal(Object.values((await active()).logiPotwierdzen).filter(l=>l.typ==='potwierdzenie').length,4);
 assert.deepEqual({...await read(mainRef),aktywnaWymiana:null},x.mainData);
});
test('EVENT V4 lifecycle rollback if event write is denied by emulator rules',async()=>{
 await lifecycleSeed();const w=await active(),r=w.wymiany[0],e=await read(eventRef);
 await setDoc(eventRef,{...e,testBlockEventConfirm:true});const before=await read(mainRef),blocked=await read(eventRef);
 await assert.rejects(api.zmienRozpiskeEventV4(lifeReq(w),{login:r.od,rola:'czlonek'}));
 assert.deepEqual(await read(mainRef),before);assert.deepEqual(await read(eventRef),blocked);
});
test('EVENT V4 lifecycle concurrent confirmations from same revision do not duplicate or partially apply',async()=>{
 await lifecycleSeed();const w=await active(),[a,b]=w.wymiany;
 const results=await Promise.allSettled([api.zmienRozpiskeEventV4(lifeReq(w,'confirm',a.rowId),lifeAdmin),api.zmienRozpiskeEventV4(lifeReq(w,'confirm',b.rowId),lifeAdmin)]);
 assert.equal(results.filter(r=>r.status==='fulfilled'&&r.value===true).length,1);assert.equal(results.filter(r=>r.status==='rejected').length,1);
 const next=await active(),e=await read(eventRef);assert.equal(next.wersjaRozpiski,1);assert.equal(Object.keys(next.potwierdzone).length,1);
 for(const r of [a,b])assert.equal(e.posiadaneEvent[receiverKey(r)]===true,next.potwierdzone[r.od]===true);
});
test('EVENT V4 lifecycle edit/remove uses stable ID, current stock and immutable confirmed rows',async()=>{
 await lifecycleSeed();let w=await active();const r=w.wymiany.find(r=>r.receiverId==='P1');
 await assert.rejects(api.zmienRozpiskeEventV4(lifeReq(w,'remove',r.rowId),{login:r.od,rola:'czlonek'}),/administrator/);
 // Simulate card obtained independently: pending row cannot be confirmed but may be removed.
 const e=await read(eventRef);await setDoc(eventRef,{...e,posiadaneEvent:{...e.posiadaneEvent,[receiverKey(r)]:true}});
 await assert.rejects(api.zmienRozpiskeEventV4(lifeReq(w,'confirm',r.rowId),lifeAdmin));
 assert.equal(await api.zmienRozpiskeEventV4(lifeReq(w,'remove',r.rowId),lifeAdmin),true);
 w=await active();assert.ok(!w.wymiany.some(v=>v.rowId===r.rowId));assert.equal(w.wersjaRozpiski,1);
 const next=w.wymiany[0];await api.zmienRozpiskeEventV4(lifeReq(w,'confirm',next.rowId),lifeAdmin);w=await active();
 await assert.rejects(api.zmienRozpiskeEventV4(lifeReq(w,'remove',next.rowId),lifeAdmin),/niezmienna/);
 await assert.rejects(api.zmienRozpiskeEventV4({...lifeReq(w,'replace',next.rowId),replacement:{receiverId:'P2',deckId:'T1',card:'Karta 1'}},lifeAdmin),/niezmienna/);
});
test('EVENT V4 lifecycle replaces only pending row and preserves donor ID, rejects bad replacements',async()=>{
 await lifecycleSeed();let w=await active();const row=w.wymiany.find(r=>r.receiverId==='P1');
 await assert.rejects(api.zmienRozpiskeEventV4({...lifeReq(w,'replace',row.rowId),replacement:{receiverId:row.donorId,deckId:row.deckId,card:row.karta}},lifeAdmin));
 const e=await read(eventRef),before=await read(mainRef);let chosen=null;
 for(const p of before.czlonkowie){
  if(p.id===row.receiverId||p.id===row.donorId)continue;
  const replacement={receiverId:p.id,deckId:row.deckId,card:row.karta};
  try{const ok=await api.zmienRozpiskeEventV4({...lifeReq(w,'replace',row.rowId),replacement},lifeAdmin);if(ok===true){chosen=replacement;break;}}catch{}
 }
 assert.ok(chosen);w=await active();const changed=w.wymiany.find(v=>v.rowId===row.rowId);assert.equal(changed.donorId,row.donorId);assert.equal(changed.receiverId,chosen.receiverId);assert.equal(w.wersjaRozpiski,1);assert.deepEqual(await read(eventRef),e);
});
test('EVENT V4 lifecycle close archives once, partial close explicit, no card changes; event reset afterwards allowed',async()=>{
 const x=await lifecycleSeed();let w=await active();await api.zmienRozpiskeEventV4(lifeReq(w),lifeAdmin);w=await active();const e=await read(eventRef);
 await assert.rejects(api.zmienRozpiskeEventV4(lifeReq(w,'close'),lifeAdmin),/niepełnej/);
 await assert.rejects(api.resetEventAtomowo(e.eventEpoch,e.talieEvent),/aktywna|aktywną/);
 assert.equal(await api.zmienRozpiskeEventV4({...lifeReq(w,'close'),allowIncomplete:true},lifeAdmin),true);
 assert.equal(await active(),null);assert.deepEqual(await read(eventRef),e);
 const hist=await api.pobierzHistorieWymian();assert.equal(hist.length,1);assert.equal(hist[0].idRozpiski,w.idRozpiski);assert.equal(hist[0].potwierdzonychCount,1);assert.equal(hist[0].powodZamkniecia,'zamkniecie_niepelnej');assert.deepEqual(hist[0].wymiany,w.wymiany);
 assert.equal(hist[0].typWymiany,'event');assert.equal(hist[0].algorytm,'event-v4');assert.deepEqual(hist[0].logiPotwierdzen,api.logiRozpiski(w));assert.deepEqual(hist[0].potwierdzone,w.potwierdzone);
 await assert.rejects(api.zmienRozpiskeEventV4({...lifeReq(w,'close'),allowIncomplete:true},lifeAdmin));assert.deepEqual(await api.pobierzHistorieWymian(),hist);
 assert.notEqual(await api.resetEventAtomowo(e.eventEpoch,e.talieEvent),x.eventData.eventEpoch);
});
test('EVENT V4 complete close preserves all audit entries and concurrent double close archives once',async()=>{
 await lifecycleSeed();let w=await active();
 for(const row of w.wymiany){await api.zmienRozpiskeEventV4(lifeReq(await active(),'confirm',row.rowId),lifeAdmin);}
 w=await active();const eventBefore=await read(eventRef),logs=api.logiRozpiski(w);
 assert.equal(logs.filter(l=>l.typ==='potwierdzenie').length,w.wymiany.length);
 const req=lifeReq(w,'close');
 const results=await Promise.allSettled([api.zmienRozpiskeEventV4(req,lifeAdmin),api.zmienRozpiskeEventV4(req,lifeAdmin)]);
 assert.equal(results.filter(r=>r.status==='fulfilled'&&r.value===true).length,1);
 assert.equal(results.filter(r=>r.status==='rejected').length,1);
 assert.equal(await active(),null);assert.deepEqual(await read(eventRef),eventBefore);
 const hist=await api.pobierzHistorieWymian();assert.equal(hist.length,1);assert.equal(hist[0].idRozpiski,w.idRozpiski);assert.equal(hist[0].powodZamkniecia,'zamkniecie');
 assert.equal(hist[0].potwierdzonychCount,w.wymiany.length);assert.deepEqual(hist[0].logiPotwierdzen,logs);assert.deepEqual(hist[0].potwierdzone,w.potwierdzone);
});
test('EVENT V4 lifecycle blocks full, legacy and automatic restore across marked active plans and rejects imported marked plan',async()=>{
 const x=await lifecycleSeed(),saved=await read(mainRef),w=saved.aktywnaWymiana;
 await api.zapiszAutoBackup('przed_przywracaniem');const backup=(await backups()).find(b=>b.data().powod==='przed_przywracaniem').id;
 for(const restore of [()=>api.przywrocPelnyBackup({main:x.mainData}),()=>api.przywrocPelnyBackup({dane:x.mainData}),()=>api.przywrocAutoBackup(backup)])await assert.rejects(restore(),/backupu/);
 assert.deepEqual(await read(mainRef),saved);assert.deepEqual(await read(eventRef),x.eventData);
 await api.zmienRozpiskeEventV4({...lifeReq(w,'close'),allowIncomplete:true},lifeAdmin);
 const closed=await read(mainRef);await assert.rejects(api.przywrocPelnyBackup({main:saved}),/backupu/);await assert.rejects(api.przywrocAutoBackup(backup),/backupu/);assert.deepEqual(await read(mainRef),closed);
});
test('EVENT V4 lifecycle offline confirm/edit/close blocked, fresh explicit retry only',async()=>{
 await lifecycleSeed();const w=await active(),m=await read(mainRef),e=await read(eventRef);
 try{await disableNetwork(db);for(const request of [lifeReq(w),lifeReq(w,'remove'),{...lifeReq(w,'close'),allowIncomplete:true}])await assert.rejects(api.zmienRozpiskeEventV4(request,lifeAdmin),/połączenia/);}finally{await enableNetwork(db);}
 assert.deepEqual(await read(mainRef),m);assert.deepEqual(await read(eventRef),e);
 assert.equal(await api.zmienRozpiskeEventV4(lifeReq(w),lifeAdmin),true);
});

test('EVENT V4 lifecycle concurrent close and confirmation: either close first or confirm first, never orphaned ownership',async()=>{
 await lifecycleSeed();const w=await active(),r=w.wymiany[0];
 const results=await Promise.allSettled([api.zmienRozpiskeEventV4(lifeReq(w),lifeAdmin),api.zmienRozpiskeEventV4({...lifeReq(w,'close'),allowIncomplete:true},lifeAdmin)]);
 assert.equal(results.filter(v=>v.status==='fulfilled'&&v.value===true).length,1);assert.equal(results.filter(v=>v.status==='rejected').length,1);
 const current=await active(),e=await read(eventRef),history=await api.pobierzHistorieWymian();
 if(current){assert.equal(current.potwierdzone[r.od],true);assert.equal(e.posiadaneEvent[receiverKey(r)],true);assert.equal(history.length,0);}
 else{assert.equal(history.length,1);assert.equal(history[0].potwierdzonychCount,0);assert.notEqual(e.posiadaneEvent[receiverKey(r)],true);}
});
test('EVENT V4 restore and publish cannot race into a silently restored active plan',async()=>{
 const x=await eventPublicationSeed(),r=await x.build();
 const results=await Promise.allSettled([api.zapiszRozpiskeEventV4(r,'tester'),api.przywrocPelnyBackup({main:x.mainData,event:x.eventData})]);
 assert.equal(results.filter(v=>v.status==='fulfilled').length,1);assert.equal(results.filter(v=>v.status==='rejected').length,1);
 const m=await read(mainRef);
 if(results[0].status==='fulfilled'){assert.equal(m.aktywnaWymiana.eventV4Schema,1);assert.deepEqual(m.aktywnaWymiana.wymiany.map(v=>v.donorId),r.rows.map(v=>v.donorId));}
 else{assert.equal(m.aktywnaWymiana,null);assert.deepEqual(m.eventMembershipV1.approvals,[]);}
 assert.deepEqual(await read(eventRef),x.eventData);
});

test('EVENT V4 marked active plan cannot be replaced by ordinary V4 publication',async()=>{
 const x=await eventPublicationSeed();
 // Keep the real EVENT fixture roster and supply an independently valid
 // ordinary 15-deck collection using the same stable member IDs.
 const donor=x.mainData.czlonkowie[0],receiver=x.mainData.czlonkowie[1];
 const ordinary={...x.mainData,talie:v4Data().talie,posiadane:{[donor.id+'_t0_C1']:true},duplikaty:{[donor.id+'_t0_C1']:true}};
 await setDoc(mainRef,ordinary);
 const at=Date.now(),request={expected:snapshotKey(ordinary),kind:'złote',algorithm:'v4',rows:[{od:donor.nazwa,do:receiver.nazwa,talia:'T1',karta:'C1'}],seasonId:x.season.seasonId,seasonStart:x.season.seasonStart,signalAt:at,signal:signals(ordinary.czlonkowie,ordinary.walki,x.season.seasonStart,at)};
 const eventRequest=await x.build();
 assert.equal(await api.zapiszRozpiskeEventV4(eventRequest,'tester'),true);
 const before=await read(mainRef),e=await read(eventRef),seasonBefore=await read(membershipSeason);
 assert.equal(before.aktywnaWymiana.eventV4Schema,1);
 assert.equal(await api.zapiszRozpiskeV4(request,'admin'),'Najpierw zakończ aktywny EVENT V4.');
 assert.deepEqual(await read(mainRef),before);assert.deepEqual(await read(eventRef),e);assert.deepEqual(await read(membershipSeason),seasonBefore);
 // Positive control: the SAME ordinary request is valid when the EVENT
 // round is explicitly closed. Do not mask an invalid request with a guard.
 assert.equal(await api.zmienRozpiskeEventV4({...lifeReq(before.aktywnaWymiana,'close'),allowIncomplete:true},lifeAdmin),true);
 assert.equal(await api.zapiszRozpiskeV4(request,'admin'),true);
 const after=await read(mainRef);
 assert.equal(after.aktywnaWymiana.algorytm,'v4');assert.deepEqual(after.aktywnaWymiana.wymiany,request.rows);
 assert.deepEqual({...after,aktywnaWymiana:null},ordinary);assert.deepEqual(await read(eventRef),e);assert.deepEqual(await read(membershipSeason),seasonBefore);
});

async function seedEventImport(f=eventImportFixture()){
 await setDoc(mainRef,f.main);await setDoc(eventRef,f.event);return f;
}
const selectionEvent={ids:["1","2"],confirmedLosses:[]};
const guardedEventImport=(scan,selection)=>api.zapiszSmartImportEvent(scan,selection,eventImportManifest(scan,selection));
const counts=({total,skipped})=>({total,skipped});
test("SMART EVENT import writes complete circle, protects same-circle losses, preserves ordinary fields and backs up both docs",async()=>{
 const f=await seedEventImport();
 const result=await guardedEventImport(f.scan,selectionEvent);assert.deepEqual(counts(result),{total:7,skipped:2});assert.equal(result.verification.status,"verified");assert.equal(result.verification.checkedSlots,126);
 const expectedMain={...f.main,czlonkowie:f.main.czlonkowie.map(c=>c.id===2?{...c,kragEvent:2}:c)};
 const expectedEvent={...f.event,posiadaneEvent:{[f.key]:true,[f.key2]:true,"1_e0_Card 2":true,"2_e0_Card 2":true},duplikatyEvent:{[f.key]:true,"1_e0_Card 2":true,"2_e0_Card 2":true}};
 assert.deepEqual(await read(mainRef),expectedMain);assert.deepEqual(await read(eventRef),expectedEvent);
 const copies=await backups();assert.equal(copies.length,1);assert.equal(copies[0].data().powod,"przed_importem_skanu_event");assert.deepEqual(copies[0].data().main,f.main);
 const copy=await read(doc(db,"gang_backupy",copies[0].data().eventBackupId));assert.deepEqual(copy.event,f.event);
 await assert.rejects(guardedEventImport(f.scan,selectionEvent));assert.equal((await backups()).length,1);
 await api.przywrocAutoBackup(copies[0].id);const {[MEMBERSHIP_FIELD]:memory,eventImportRestoreRevision:restoreRevision,...restored}=await read(mainRef);assert.deepEqual(restored,f.main);assert.equal(memory.version,1);assert.deepEqual(memory.approvals,[]);assert.ok(memory.revision);assert.equal(restoreRevision,memory.revision);assert.deepEqual(await read(eventRef),f.event);
});
test("SMART EVENT selected same-circle loss removes both flags, unselected member untouched",async()=>{
 const f=await seedEventImport();const r=await guardedEventImport(f.scan,{ids:["1"],confirmedLosses:[f.key]});
 assert.equal(r.total,4);assert.deepEqual(await read(mainRef),f.main);
 const e=await read(eventRef);assert.equal(e.posiadaneEvent[f.key],undefined);assert.equal(e.duplikatyEvent[f.key],undefined);assert.equal(e.posiadaneEvent[f.key2],true);assert.equal(e.duplikatyEvent[f.key3],true);
});
for(const [name,mutate] of [
 ["new epoch with reused decks",f=>f.event.eventEpoch="next"],
 ["unrelated selected card changed",f=>f.event.posiadaneEvent["1_e1_Card 0"]=true],
 ["active legacy event",f=>f.main.aktywnaWymiana={typWymiany:"event"}],
 ["active V4 event",f=>f.main.aktywnaWymiana={typWymiany:"event",algorytm:"V4",eventV4Schema:1}],
 ["malformed guarded V4 round",f=>f.main.aktywnaWymiana={typWymiany:"zwykla",eventV4Schema:1}],
 ["backup denied",f=>f.main.testBlockBackup=true],
 ["event circle changed",f=>f.main.czlonkowie[1].kragEvent=3]
])test("SMART EVENT rejects "+name+" atomically",async()=>{const f=eventImportFixture();mutate(f);await seedEventImport(f);await assert.rejects(guardedEventImport(f.scan,selectionEvent));assert.deepEqual(await read(mainRef),f.main);assert.deepEqual(await read(eventRef),f.event);assert.equal((await backups()).length,0);});
test("SMART EVENT preserves concurrently changed ordinary data and active ordinary round",async()=>{
 const f=eventImportFixture();f.main.czlonkowie[0].krag=12;f.main.posiadane={changed:true};f.main.aktywnaWymiana={typWymiany:"zwykla",wymiany:[]};await seedEventImport(f);
 assert.equal((await guardedEventImport(f.scan,selectionEvent)).total,7);
 assert.deepEqual(await read(mainRef),{...f.main,czlonkowie:f.main.czlonkowie.map(c=>c.id===2?{...c,kragEvent:2}:c)});
});

/* Combined SMART IMPORT EVENT + actual EVENT V4 publication and lifecycle.
 * Only synthetic fixture data and the existing demo-family-scanner emulator. */
function combinedEventScan(m,e,row){
 const scan=eventImportFixture().scan, template=scan.gracze[0],player=m.czlonkowie.find(p=>String(p.id)===row.receiverId),at=Date.now();
 assert.ok(player);
 const stamp=offset=>new Date(at+offset).toISOString();
 const base=structuredClone({data:stamp(-60000),eventEpoch:eventImportEpoch(m,e),eventImportVersion:1,czlonkowie:m.czlonkowie,talieEvent:e.talieEvent,posiadaneEvent:e.posiadaneEvent,duplikatyEvent:e.duplikatyEvent});
 const key=row.receiverId+"_"+row.deckId+"_"+row.card;
 assert.notEqual(e.posiadaneEvent[key],true);
 const talie=e.talieEvent.map(d=>{
  const karty=d.karty.map(k=>{const id=player.id+"_"+d.id+"_"+k.nazwa;return {nazwa:k.nazwa,status:e.duplikatyEvent[id]?"DUPLIKAT":e.posiadaneEvent[id]||id===key?"POSIADA":"BRAK"};});
  const values=karty.map(k=>k.status),frame={tozsamosc:{ok:true},glowny:values,glowny_surowy:values,kontrolny:values,statusy:values,korekty:[]};
  return {numer:d.numer,talia_id:d.id,nazwa:d.nazwa,typ:"event",karty,precision:{klatki:[structuredClone(frame),structuredClone(frame)]}};
 });
 const count=talie.flatMap(d=>d.karty).filter(k=>k.status!=="BRAK").length,run=player.kragEvent;
 const album={tryb:"auto",klatki:[{klatka:1,shell:true,y:700,odczyt:[run,count]},{klatka:2,shell:true,y:701,odczyt:[run,count]}]};
 const p={...template,id:player.id,nazwa:player.nazwa,czas_skanu:stamp(-30000),runEvent:run,runEvent_po:run,licznikEvent:count,licznikEvent_po:count,odczytane:count,album_przed:album,album_po:structuredClone(album),talie};
 return {scan:{...scan,eventEpoch:base.eventEpoch,katalog_przed:base,cel_id:[String(player.id)],pelny_gang:false,data_start:stamp(-50000),data:stamp(-1000),gracze:[p]},selection:{ids:[String(player.id)],confirmedLosses:[]},key};
}
test("COMBINED import first invalidates frozen EVENT V4 preview; fresh publication succeeds",async()=>{
 const x=await eventPublicationSeed(),request=await x.build(),f=combinedEventScan(x.mainData,x.eventData,request.rows[0]);
 assert.deepEqual(counts(await guardedEventImport(f.scan,f.selection)),{total:1,skipped:0});
 assert.deepEqual(await read(mainRef),x.mainData);
 assert.deepEqual(await read(eventRef),{...x.eventData,posiadaneEvent:{...x.eventData.posiadaneEvent,[f.key]:true}});
 const m=await read(mainRef),e=await read(eventRef);
 await assert.rejects(api.zapiszRozpiskeEventV4(request,"tester"),/zmieniły/);
 assert.deepEqual(await read(mainRef),m);assert.deepEqual(await read(eventRef),e);
 assert.equal(await api.zapiszRozpiskeEventV4(await x.build(),"tester"),true);
});
test("COMBINED actual publication and import race allow exactly one write",async()=>{
 const x=await eventPublicationSeed(),r=await x.build(),f=combinedEventScan(x.mainData,x.eventData,r.rows[0]);
 const result=await Promise.allSettled([api.zapiszRozpiskeEventV4(r,"tester"),guardedEventImport(f.scan,f.selection)]);
 assert.equal(result.filter(v=>v.status==="fulfilled").length,1);assert.equal(result.filter(v=>v.status==="rejected").length,1);
 const m=await read(mainRef),e=await read(eventRef),copies=await backups();
 if(result[0].status==="fulfilled"){assert.equal(result[0].value,true);assert.equal(m.aktywnaWymiana.eventV4Schema,1);assert.deepEqual(e,x.eventData);assert.equal(copies.length,1);assert.equal(copies[0].data().powod,"przed_publikacja_event_v4");}
 else{assert.deepEqual(counts(result[1].value),{total:1,skipped:0});assert.equal(result[1].value.verification.status,"verified");assert.deepEqual(m,x.mainData);assert.deepEqual(e,{...x.eventData,posiadaneEvent:{...x.eventData.posiadaneEvent,[f.key]:true}});assert.equal(copies.length,1);assert.deepEqual(copies[0].data().main,x.mainData);}
});
test("COMBINED published plan blocks import, confirmation and close invalidate stale report",async()=>{
 const x=await eventPublicationSeed(),r=await x.build(),f=combinedEventScan(x.mainData,x.eventData,r.rows[0]);
 assert.equal(await api.zapiszRozpiskeEventV4(r,"tester"),true);
 const w=await active(),row=w.wymiany[0];
 const before=await read(mainRef);
 await assert.rejects(guardedEventImport(f.scan,f.selection),/aktywna|aktywną/);
 assert.deepEqual(await read(mainRef),before);assert.deepEqual(await read(eventRef),x.eventData);assert.equal((await backups()).length,1);
 assert.equal(await api.zmienRozpiskeEventV4(lifeReq(w,"confirm",row.rowId),lifeAdmin),true);
 assert.equal((await read(eventRef)).posiadaneEvent[f.key],true);
 const current=await active();assert.equal(await api.zmienRozpiskeEventV4({...lifeReq(current,"close"),allowIncomplete:true},lifeAdmin),true);
 const closed=await read(mainRef),e=await read(eventRef);
 await assert.rejects(guardedEventImport(f.scan,f.selection),/Kolekcja zmieniła/);
 assert.deepEqual(await read(mainRef),closed);assert.deepEqual(await read(eventRef),e);assert.equal((await backups()).length,2);
});
test("COMBINED reset rejects malformed guarded V4 marker and invalidates pre-reset scan",async()=>{
 const x=await eventPublicationSeed(),r=await x.build(),f=combinedEventScan(x.mainData,x.eventData,r.rows[0]);
 const malformed={...x.mainData,aktywnaWymiana:{typWymiany:"zwykla",eventV4Schema:1}};
 await setDoc(mainRef,malformed);
 await assert.rejects(api.resetEventAtomowo(x.eventData.eventEpoch,x.eventData.talieEvent),/aktywną/);
 assert.deepEqual(await read(mainRef),malformed);assert.deepEqual(await read(eventRef),x.eventData);
 await setDoc(mainRef,x.mainData);assert.notEqual(await api.resetEventAtomowo(x.eventData.eventEpoch,x.eventData.talieEvent),x.eventData.eventEpoch);
 const m=await read(mainRef),e=await read(eventRef);
 await assert.rejects(guardedEventImport(f.scan,f.selection),/Event zmienił/);
 assert.deepEqual(await read(mainRef),m);assert.deepEqual(await read(eventRef),e);assert.equal((await backups()).length,0);
});
test("COMBINED actual import backup cannot restore during EVENT V4; after close paired restore refreshes membership",async()=>{
 const x=await eventPublicationSeed(),r=await x.build(),f=combinedEventScan(x.mainData,x.eventData,r.rows[0]);
 await guardedEventImport(f.scan,f.selection);
 const [copy]=await backups();assert.equal(copy.data().powod,"przed_importem_skanu_event");
 assert.equal(await api.zapiszRozpiskeEventV4(await x.build(),"tester"),true);
 const w=await active(),m=await read(mainRef),e=await read(eventRef);
 await assert.rejects(api.przywrocAutoBackup(copy.id),/backupu/);
 assert.deepEqual(await read(mainRef),m);assert.deepEqual(await read(eventRef),e);
 assert.equal(await api.zmienRozpiskeEventV4({...lifeReq(w,"close"),allowIncomplete:true},lifeAdmin),true);
 assert.equal(await api.przywrocAutoBackup(copy.id),true);
 const {[MEMBERSHIP_FIELD]:memory,eventImportRestoreRevision:restoreRevision,...restored}=await read(mainRef);assert.deepEqual(restored,x.mainData);assert.equal(memory.version,1);assert.deepEqual(memory.approvals,[]);assert.ok(memory.revision);assert.equal(restoreRevision,memory.revision);
 assert.deepEqual(await read(eventRef),x.eventData);
});

/* RELEASE HARDENING: actual transactional API, emulator only. */
test("HARDENING fresh import rejected after exact paired restore; new catalogue works",async()=>{
 const x=await eventPublicationSeed(),r=await x.build(),f=combinedEventScan(x.mainData,x.eventData,r.rows[0]);
 assert.equal((await guardedEventImport(f.scan,f.selection)).total,1);
 const copy=(await backups()).find(b=>b.data().powod==="przed_importem_skanu_event");
 await api.przywrocAutoBackup(copy.id);
 const m=await read(mainRef),e=await read(eventRef),count=(await backups()).length;
 assert.deepEqual(e,x.eventData);assert.deepEqual(m.czlonkowie,x.mainData.czlonkowie);
 assert.notEqual(eventImportEpoch(m,e),f.scan.eventEpoch);
 await assert.rejects(guardedEventImport(f.scan,f.selection),/przywrócono backup/);
 assert.deepEqual(await read(mainRef),m);assert.deepEqual(await read(eventRef),e);assert.equal((await backups()).length,count);
 const fresh=combinedEventScan(m,e,r.rows[0]);
 assert.equal((await guardedEventImport(fresh.scan,fresh.selection)).total,1);
});
test("HARDENING full and legacy partial restore rotate import generation even for identical collections",async()=>{
 const x=await eventPublicationSeed(),r=await x.build(),f=combinedEventScan(x.mainData,x.eventData,r.rows[0]);
 await api.przywrocPelnyBackup({main:x.mainData,event:x.eventData});
 const first=await read(mainRef);assert.ok(first.eventImportRestoreRevision);
 await assert.rejects(guardedEventImport(f.scan,f.selection),/przywrócono backup/);
 const second=combinedEventScan(first,x.eventData,r.rows[0]);
 await api.przywrocPelnyBackup({dane:first});
 const latest=await read(mainRef);assert.notEqual(latest.eventImportRestoreRevision,first.eventImportRestoreRevision);
 assert.deepEqual(await read(eventRef),x.eventData);
 await assert.rejects(guardedEventImport(second.scan,second.selection),/przywrócono backup/);
 const fresh=combinedEventScan(latest,x.eventData,r.rows[0]);
 assert.equal((await guardedEventImport(fresh.scan,fresh.selection)).total,1);
});
test("HARDENING prepublication and postclose copies include matching main event history; no per-confirm copy",async()=>{
 const x=await eventPublicationSeed(),r=await x.build(),hr=doc(db,"gang","historia");
 const originalHistory={historia:"[]"};await setDoc(hr,originalHistory);
 await api.zapiszRozpiskeEventV4(r,"tester");
 let all=await backups();assert.equal(all.length,1);
 const pre=all[0].data();assert.equal(pre.powod,"przed_publikacja_event_v4");assert.deepEqual(pre.main,x.mainData);
 assert.deepEqual((await read(doc(db,"gang_backupy",pre.eventBackupId))).event,x.eventData);
 assert.deepEqual((await read(doc(db,"gang_backupy",pre.extraBackupIds.historia))).section,originalHistory);
 let w=await active();await api.zmienRozpiskeEventV4(lifeReq(w),lifeAdmin);
 assert.equal((await backups()).length,1);w=await active();
 await api.zmienRozpiskeEventV4({...lifeReq(w,"close"),allowIncomplete:true},lifeAdmin);
 all=await backups();assert.equal(all.length,2);
 const post=all.find(b=>b.data().powod==="po_zamknieciu_event_v4"),d=post.data();
 assert.deepEqual(d.main,await read(mainRef));assert.equal(d.main.aktywnaWymiana,null);
 assert.deepEqual((await read(doc(db,"gang_backupy",d.eventBackupId))).event,await read(eventRef));
 assert.deepEqual((await read(doc(db,"gang_backupy",d.extraBackupIds.historia))).section,await read(hr));
 const expected=await read(eventRef),expectedHistory=await read(hr);
 await setDoc(eventRef,x.eventData);await setDoc(hr,originalHistory);
 assert.equal(await api.przywrocAutoBackup(post.id),true);
 assert.deepEqual(await read(eventRef),expected);assert.deepEqual(await read(hr),expectedHistory);assert.equal(await active(),null);
});
test("HARDENING denied prepublication backup rolls back round and all copies",async()=>{
 const x=await eventPublicationSeed(),m={...x.mainData,testBlockBackup:true};await setDoc(mainRef,m);
 await assert.rejects(api.zapiszRozpiskeEventV4(await x.build(),"tester"));
 assert.deepEqual(await read(mainRef),m);assert.deepEqual(await read(eventRef),x.eventData);
 assert.equal((await getDocs(collection(db,"gang_backupy"))).size,0);
});
test("HARDENING denied close backup leaves active round, history and existing copy intact",async()=>{
 await lifecycleSeed();const w=await active(),m={...await read(mainRef),testBlockBackup:true};await setDoc(mainRef,m);
 const e=await read(eventRef),copies=(await getDocs(collection(db,"gang_backupy"))).size;
 await assert.rejects(api.zmienRozpiskeEventV4({...lifeReq(w,"close"),allowIncomplete:true},lifeAdmin));
 assert.deepEqual(await read(mainRef),m);assert.deepEqual(await read(eventRef),e);
 assert.deepEqual(await api.pobierzHistorieWymian(),[]);assert.equal((await getDocs(collection(db,"gang_backupy"))).size,copies);
});
test("HARDENING bounded round backup retention deletes old history companion too",async()=>{
 const x=await eventPublicationSeed();
 for(let i=0;i<10;i++){
  const id="old_round_"+i,history=id+"_historia",ev=id+"_event";
  await setDoc(doc(db,"gang_backupy",id),{timestamp:i+1,powod:"po_zamknieciu_event_v4",main:x.mainData,eventBackupId:ev,extraBackupIds:{historia:history}});
  await setDoc(doc(db,"gang_backupy",history),{kind:"event",timestamp:i+1,section:{historia:"[]"}});
  await setDoc(doc(db,"gang_backupy",ev),{kind:"event",timestamp:i+1,event:x.eventData});
 }
 await api.zapiszRozpiskeEventV4(await x.build(),"tester");
 assert.equal((await backups()).length,10);
 for(const id of ["old_round_0","old_round_0_event","old_round_0_historia"])assert.equal((await getDocFromServer(doc(db,"gang_backupy",id))).exists(),false);
});

test('REPLACEMENT FIX: actual changed ordinary and legacy event row, fresh stock, conflict and collection isolation',async()=>{
 for(const kind of ['złote','diamentowe','event']){
  const ev=kind==='event',typ=kind==='złote'?'złota':'diamentowa',prefix=ev?'E':'O',t={id:prefix,nazwa:prefix+' deck',karty:[{nazwa:'old',typ},{nazwa:'new',typ}]};
  const members=[{id:'D',nazwa:'D'},{id:'A',nazwa:'A'},{id:'B',nazwa:'B'}];
  const old={od:'D',do:'A',talia:t.nazwa,karta:'old'},row={od:'D',do:'B',talia:t.nazwa,karta:'new'},k='D_'+prefix+'_new';
  const w={idRozpiski:'replace-'+kind,wersjaRozpiski:0,typWymiany:kind,wymiany:[old],potwierdzone:{},potwierdzoneTs:{},logiPotwierdzen:{}};
  const m={czlonkowie:members,talie:ev?[]:[t],posiadane:ev?{}:{[k]:true},duplikaty:ev?{}:{[k]:true},aktywnaWymiana:w};
  const e={talieEvent:ev?[t]:[],posiadaneEvent:ev?{[k]:true}:{},duplikatyEvent:ev?{[k]:true}:{}};
  await setDoc(mainRef,m);await setDoc(eventRef,e);
  const ocz={id:w.idRozpiski,wersja:0},request={index:0,before:old,row};
  const stale=ev?{...e,duplikatyEvent:{}}:{...m,duplikaty:{}};
  await setDoc(ev?eventRef:mainRef,stale);
  assert.equal(await api.ustawWymianyAktywnej([row],'D',ocz,'admin',request),'brak');
  await setDoc(mainRef,m);await setDoc(eventRef,e);
  const result=await Promise.all([api.ustawWymianyAktywnej([row],'D',ocz,'admin',request),api.ustawWymianyAktywnej([row],'D',ocz,'deputy',request)]);
  assert.equal(result.filter(r=>r===true).length,1);assert.equal(result.filter(r=>r==='brak').length,1);
  const saved=await read(mainRef);
  assert.deepEqual(saved.aktywnaWymiana.wymiany,[row]);assert.equal(saved.aktywnaWymiana.wersjaRozpiski,1);assert.deepEqual(saved.posiadane,m.posiadane);assert.deepEqual(await read(eventRef),e);
 }
});

test("EVENT GUARD rejects missing or altered approval before any write",async()=>{
 const f=await seedEventImport(),manifest=eventImportManifest(f.scan,selectionEvent);
 await assert.rejects(api.zapiszSmartImportEvent(f.scan,selectionEvent),/GUARD/);
 manifest.changes.pop();
 await assert.rejects(api.zapiszSmartImportEvent(f.scan,selectionEvent,manifest),/GUARD/);
 assert.deepEqual(await read(mainRef),f.main);assert.deepEqual(await read(eventRef),f.event);assert.equal((await backups()).length,0);
});
test("EVENT GUARD explicit exclusion and protected losses reported separately",async()=>{
 const f=await seedEventImport(),r=await guardedEventImport(f.scan,{ids:["1"],confirmedLosses:[]});
 assert.equal(r.verification.status,"verified");assert.equal(r.verification.checkedSlots,63);
 assert.deepEqual(r.verification.excluded,[{id:"2",nazwa:"Two"}]);assert.equal(r.verification.skipped.length,2);
 assert.equal((await read(mainRef)).czlonkowie[1].kragEvent,1);
});

// Full synthetic reproduction carried over from diagnostic branch; no MAIN changes.
function guardLabFixture(now=Date.now()){
 const f=eventImportFixture(now), stamp=offset=>new Date(now+offset).toISOString();
 const members=Array.from({length:19},(_,i)=>({id:i+1,nazwa:"Lab "+(i+1),krag:2,kragEvent:1}));
 const oldKey="2_e0_Card 0", disputed=["1_e0_Card 0","1_e0_Card 1"];
 const m={...f.main,czlonkowie:members};
 const e={...f.event,posiadaneEvent:{[oldKey]:true},duplikatyEvent:{}};
 const expected={};
 const players=members.map((p,i)=>{
  const limit=i===0?2:i<=7?6:5,run=i===1?2:1;
  const talie=e.talieEvent.map((d,j)=>{
   const karty=d.karty.map((k,x)=>{
    const key=p.id+"_"+d.id+"_"+k.nazwa;
    const status=j===0&&x<limit&&key!==oldKey?"POSIADA":"BRAK";
    if(status==="POSIADA")expected[key]=true;
    return {nazwa:k.nazwa,status};
   });
   const values=karty.map(k=>k.status),frame={tozsamosc:{ok:true},glowny:values,glowny_surowy:values,kontrolny:values,statusy:values,korekty:[]};
   return {numer:d.numer,talia_id:d.id,nazwa:d.nazwa,typ:"event",karty,precision:{klatki:[structuredClone(frame),structuredClone(frame)]}};
  });
  const count=talie.flatMap(d=>d.karty).filter(k=>k.status!=="BRAK").length;
  const album={tryb:"auto",klatki:[{klatka:1,shell:true,y:700,odczyt:[run,count]},{klatka:2,shell:true,y:701,odczyt:[run,count]}]};
  return {...f.scan.gracze[0],id:p.id,nazwa:p.nazwa,czas_skanu:stamp(-30000),runEvent:run,runEvent_po:run,licznikEvent:count,licznikEvent_po:count,odczytane:count,album_przed:album,album_po:structuredClone(album),talie};
 });
 const ids=members.map(p=>String(p.id));
 const scan={...f.scan,cel_id:ids,gracze:players,pelny_gang:true,katalog_przed:structuredClone({data:stamp(-60000),eventEpoch:e.eventEpoch,eventImportVersion:1,czlonkowie:members,talieEvent:e.talieEvent,posiadaneEvent:e.posiadaneEvent,duplikatyEvent:e.duplikatyEvent})};
 assert.equal(players.flatMap(p=>p.talie).flatMap(d=>d.karty).length,1197);
 assert.equal(Object.keys(expected).length,98);
 return {main:m,event:e,scan,ids,expected,disputed};
}
function labDiff(f,e){
 return f.scan.gracze.flatMap(p=>p.talie.flatMap(d=>d.karty.flatMap(k=>{
  const key=p.id+"_"+d.talia_id+"_"+k.nazwa;
  return (!!e.posiadaneEvent[key] !== (k.status!=="BRAK") || !!e.duplikatyEvent[key] !== (k.status==="DUPLIKAT"))?[key]:[];
 })));
}

test("EVENT GUARD full 1197 slots, 99 changes plus circle",async()=>{
 const f=await seedEventImport(guardLabFixture()),selection={ids:f.ids,confirmedLosses:[]},manifest=eventImportManifest(f.scan,selection);
 assert.equal(labDiff(f,f.event).length,99);
 const r=await api.zapiszSmartImportEvent(f.scan,selection,manifest);
 assert.equal(r.total,100);assert.equal(r.verification.status,"verified");
 assert.equal(r.verification.checkedSlots,1197);assert.equal(r.verification.checkedCircles,19);
 assert.deepEqual(labDiff(f,await read(eventRef)),[]);assert.equal((await backups()).length,1);
 for(const key of f.disputed)assert.equal(await api.setEventCardField("posiadaneEvent",key,null,f.event.eventEpoch),true);
 const before=await read(eventRef),check=await api.sprawdzSmartImportEvent(manifest);
 assert.equal(check.status,"mismatch");assert.equal(check.mismatches.length,2);
 assert.deepEqual(check.mismatches.map(x=>x.karta),["Card 0","Card 1"]);
 assert.deepEqual(await read(eventRef),before);assert.equal((await backups()).length,1);
});
test("EVENT GUARD 97 of 99 intentionally selected reports explicit exclusion",async()=>{
 const f=await seedEventImport(guardLabFixture()),selection={ids:f.ids.slice(1),confirmedLosses:[]};
 const r=await guardedEventImport(f.scan,selection);
 assert.equal(r.total,98);assert.equal(r.verification.status,"verified");assert.equal(r.verification.checkedSlots,1134);
 assert.deepEqual(r.verification.excluded,[{id:"1",nazwa:"Lab 1"}]);assert.deepEqual(labDiff(f,await read(eventRef)),f.disputed);
});
test("EVENT GUARD offline read-only recheck cannot report verified and adds no backup",async()=>{
 const f=await seedEventImport(),manifest=eventImportManifest(f.scan,selectionEvent);
 const r=await api.zapiszSmartImportEvent(f.scan,selectionEvent,manifest);assert.equal(r.verification.status,"verified");
 const before=await read(eventRef);
 await disableNetwork(db);
 try{assert.equal((await api.sprawdzSmartImportEvent(manifest)).status,"unavailable");}
 finally{await enableNetwork(db);}
 assert.deepEqual(await read(eventRef),before);assert.equal((await backups()).length,1);
});

test("MAIN GUARD rejects truncated plan, missing approval and missing circle atomically",async()=>{
 const f=mainGuardFixture(),a=mainApproval(f);await setDoc(mainRef,f.current);
 await assert.rejects(api.zapiszSmartImport(f.scan,a.manifest.changes.slice(0,1),[],a),/GUARD/);
 await assert.rejects(api.zapiszSmartImport(f.scan,a.manifest.changes,a.manifest.runs),/GUARD/);
 await assert.rejects(api.zapiszSmartImport(f.scan,a.manifest.changes,[],a),/GUARD/);
 await assert.rejects(api.zapiszKartyHurtem(a.manifest.changes,a.manifest.runs,f.scan),/GUARD/);
 assert.deepEqual(await read(mainRef),f.current);assert.deepEqual(await read(eventRef),event);assert.equal((await backups()).length,0);
});
test("MAIN GUARD full 2700 slots, protected loss, circle, read-only two-card mismatch",async()=>{
 const f=mainGuardFixture(Date.now(),20),a=mainApproval(f);await setDoc(mainRef,f.current);
 const r=await guardedMainImport(f,a);assert.equal(r.verification.status,"verified");assert.equal(r.verification.checkedSlots,2700);assert.equal(r.verification.checkedCircles,20);assert.equal(r.skipped,1);
 const m=await read(mainRef);assert.equal(m.posiadane["1_t0_Karta 0"],true);assert.equal(m.duplikaty["1_t0_Karta 0"],true);assert.equal(m.duplikaty["1_t0_Karta 4"],undefined);
 assert.equal(m.czlonkowie[1].krag,2);assert.equal(m.posiadane["2_t0_Karta 0"],undefined);assert.equal(m.duplikaty["2_t0_Karta 1"],true);
 for(const p of f.current.czlonkowie){assert.equal(m.posiadane[p.id+"_t0_Karta 1"],true);assert.equal(m.czlonkowie[p.id-1].kragEvent,1);}
 assert.deepEqual(await read(eventRef),event);assert.equal((await backups()).length,1);
 delete m.posiadane["1_t0_Karta 1"];delete m.posiadane["1_t0_Karta 2"];await setDoc(mainRef,m);
 const check=await api.sprawdzSmartImport(a.manifest);assert.equal(check.status,"mismatch");assert.deepEqual(check.mismatches.map(x=>x.karta),["Karta 1","Karta 2"]);assert.deepEqual(await read(mainRef),m);assert.equal((await backups()).length,1);
});
test("MAIN GUARD explicit loss consent and excluded players, offline recheck",async()=>{
 const f=mainGuardFixture(),a=mainApproval(f,{ids:["1"],confirmedLosses:["1_t0_Karta 0"]});await setDoc(mainRef,f.current);
 const r=await guardedMainImport(f,a);assert.equal(r.verification.status,"verified");assert.equal(r.verification.checkedSlots,135);assert.equal(r.skipped,0);assert.equal(r.verification.excluded.length,2);
 const m=await read(mainRef);assert.equal(m.posiadane["1_t0_Karta 0"],undefined);assert.equal(m.duplikaty["1_t0_Karta 0"],undefined);assert.equal(m.posiadane["2_t0_Karta 0"],true);assert.equal(m.czlonkowie[1].krag,1);
 await disableNetwork(db);try{assert.equal((await api.sprawdzSmartImport(a.manifest)).status,"unavailable");}finally{await enableNetwork(db);}
 assert.deepEqual(await read(mainRef),m);assert.deepEqual(await read(eventRef),event);assert.equal((await backups()).length,1);
});

async function withMissingGains(kind,keys,fn){
 globalThis.__familyImportTestAfterCommit=async(k,manifest)=>{
  assert.equal(k,kind);
  const ref=k==="event"?eventRef:mainRef,p=k==="event"?"posiadaneEvent":"posiadane",d=k==="event"?"duplikatyEvent":"duplikaty";
  const data=await read(ref);
  for(const key of keys){delete data[p][key];delete data[d][key];}
  await setDoc(ref,data);
 };
 try{return await fn();}finally{delete globalThis.__familyImportTestAfterCommit;}
}
test("REPAIR MAIN actual atomic partial and remaining gain, new backups, no event changes",async()=>{
 const f=mainGuardFixture(),a=mainApproval(f,{ids:["1"],confirmedLosses:[]});await setDoc(mainRef,f.current);
 const keys=["1_t0_Karta 1","1_t0_Karta 2"];
 const r=await withMissingGains("main",keys,()=>guardedMainImport(f,a));
 assert.equal(r.verification.status,"mismatch");assert.ok(r.repair);assert.equal((await backups()).length,1);
 const first=await api.naprawSmartImport("main",r.repair,{keys:[keys[0]],confirmedInGame:true});
 assert.equal(first.verification.status,"mismatch");assert.ok(first.repair);assert.equal(first.repairedCards,1);assert.equal((await backups()).length,2);
 await assert.rejects(api.naprawSmartImport("main",r.repair,{keys,confirmedInGame:true}));
 const second=await api.naprawSmartImport("main",first.repair,{keys:[keys[1]],confirmedInGame:true});
 assert.equal(second.verification.status,"verified");assert.equal(second.verification.checkedSlots,135);assert.equal(second.repair,null);
 assert.equal((await backups()).length,3);assert.deepEqual(await read(eventRef),event);
 const m=await read(mainRef);assert.equal(m.posiadane[keys[0]],true);assert.equal(m.posiadane[keys[1]],true);assert.equal(m.duplikaty["1_t0_Karta 0"],true);
});
test("REPAIR EVENT actual missing gain restored, MAIN untouched, original receipt cannot replay",async()=>{
 const f=await seedEventImport(),selection={ids:["1"],confirmedLosses:[]},manifest=eventImportManifest(f.scan,selection);
 const key=manifest.changes.find(z=>z.pole==="posiadaneEvent"&&z.value).key;
 const r=await withMissingGains("event",[key],()=>guardedEventImport(f.scan,selection));
 assert.equal(r.verification.status,"mismatch");assert.ok(r.repair);
 const repaired=await api.naprawSmartImport("event",r.repair,{keys:[key],confirmedInGame:true});
 assert.equal(repaired.verification.status,"verified");assert.equal(repaired.verification.checkedSlots,63);assert.deepEqual(await read(mainRef),f.main);assert.equal((await backups()).length,2);
 await assert.rejects(api.naprawSmartImport("event",r.repair,{keys:[key],confirmedInGame:true}));assert.equal((await backups()).length,2);
});
test("REPAIR rejects new selected-state change atomically, no repair backup",async()=>{
 const f=mainGuardFixture(),a=mainApproval(f,{ids:["1"],confirmedLosses:[]});await setDoc(mainRef,f.current);
 const keys=["1_t0_Karta 1","1_t0_Karta 2"],r=await withMissingGains("main",keys,()=>guardedMainImport(f,a));
 const changed=await read(mainRef);changed.posiadane["1_t1_Karta 8"]=true;await setDoc(mainRef,changed);
 await assert.rejects(api.naprawSmartImport("main",r.repair,{keys,confirmedInGame:true}),/zmieniły/);
 assert.deepEqual(await read(mainRef),changed);assert.equal((await backups()).length,1);
});

test("HARDEN MAIN malformed flags and circles reject atomically, legacy absent circle accepted",async()=>{
 const f=fixture(),a=mainApproval(f);
 for(const bad of ["false",false,0,null]){
  const changed=structuredClone(f.current);changed.posiadane[f.key]=bad;await setDoc(mainRef,changed);
  await assert.rejects(guardedMainImport(f,a),/flagi/);assert.deepEqual(await read(mainRef),changed);assert.equal((await backups()).length,0);
 }
 const changed=structuredClone(f.current);changed.czlonkowie[0].krag=0;await setDoc(mainRef,changed);
 await assert.rejects(guardedMainImport(f,a),/krąg/);assert.equal((await backups()).length,0);
 delete changed.czlonkowie[0].krag;await setDoc(mainRef,changed);
 assert.equal((await guardedMainImport(f,a)).verification.status,"verified");
 const data=await read(mainRef);data.duplikaty[f.key]="false";await setDoc(mainRef,data);
 assert.equal((await api.sprawdzSmartImport(a.manifest)).status,"context_changed");assert.equal((await backups()).length,1);
});
test("HARDEN MAIN restore revision rejects old approval and invalidates identical readback",async()=>{
 const f=fixture(),a=mainApproval(f),revision="abcdefghijklmnopqrst";await setDoc(mainRef,{...f.current,eventImportRestoreRevision:revision});
 await assert.rejects(guardedMainImport(f,a),/GUARD/);assert.equal((await backups()).length,0);
 const b={selection:a.selection,manifest:mainImportManifest(f.scan,a.selection,revision)};
 assert.equal((await guardedMainImport(f,b)).verification.status,"verified");
 const m=await read(mainRef);m.eventImportRestoreRevision="ABCDEFGHIJKLMNOPQRST";await setDoc(mainRef,m);
 assert.equal((await api.sprawdzSmartImport(b.manifest)).status,"context_changed");assert.equal((await backups()).length,1);
});
test("HARDEN conflicting server recheck cannot revive old repair receipt after values return",async()=>{
 const f=mainGuardFixture(),a=mainApproval(f,{ids:["1"],confirmedLosses:[]});await setDoc(mainRef,f.current);
 const keys=["1_t0_Karta 1","1_t0_Karta 2"],r=await withMissingGains("main",keys,()=>guardedMainImport(f,a));assert.ok(r.repair);
 const observed=await read(mainRef),changed=structuredClone(observed);changed.posiadane["1_t1_Karta 8"]=true;await setDoc(mainRef,changed);
 assert.equal((await api.sprawdzSmartImport(a.manifest)).status,"mismatch");await setDoc(mainRef,observed);
 assert.deepEqual(await api.sprawdzSmartImport(a.manifest),r.verification);
 await assert.rejects(api.naprawSmartImport("main",r.repair,{keys,confirmedInGame:true}),/aktualnego/);
 assert.deepEqual(await read(mainRef),observed);assert.equal((await backups()).length,1);
});
test("HARDEN late older import cannot replace latest repair receipt",async()=>{
 const f=mainGuardFixture(),a=mainApproval(f,{ids:["1"],confirmedLosses:[]});await setDoc(mainRef,f.current);
 const key="1_t0_Karta 1";let release,entered,attempt=0;
 const enteredPromise=new Promise(r=>{entered=r;}),gate=new Promise(r=>{release=r;});
 globalThis.__familyImportTestAfterCommit=async(kind)=>{
  assert.equal(kind,"main");const n=++attempt;
  if(n===1){entered();await gate;return;}
  const data=await read(mainRef);delete data.posiadane[key];await setDoc(mainRef,data);
 };
 let older;
 try{
  older=guardedMainImport(f,a);await enteredPromise;
  // Simulate fresh valid baseline for second import, using original synthetic data.
  await setDoc(mainRef,f.current);
  const newer=await guardedMainImport(f,a);assert.ok(newer.repair);
  release();const late=await older;assert.equal(late.verification.status,"mismatch");assert.equal(late.repair,undefined);
  const fixed=await api.naprawSmartImport("main",newer.repair,{keys:[key],confirmedInGame:true});
  assert.equal(fixed.verification.status,"verified");assert.equal((await backups()).length,3);
 }finally{release();if(older)await older.catch(()=>{});delete globalThis.__familyImportTestAfterCommit;}
});
test("HARDEN EVENT server read-only verification does not write or create backup",async()=>{
 const f=await seedEventImport(),selection={ids:["1"],confirmedLosses:[]},manifest=eventImportManifest(f.scan,selection);
 const r=await guardedEventImport(f.scan,selection);assert.equal(r.verification.status,"verified");
 const beforeMain=await read(mainRef),beforeEvent=await read(eventRef);
 assert.equal((await api.sprawdzSmartImportEvent(manifest)).status,"verified");
 assert.deepEqual(await read(mainRef),beforeMain);assert.deepEqual(await read(eventRef),beforeEvent);assert.equal((await backups()).length,1);
});

/* IDENTITIES lifecycle: actual application transactions, synthetic local emulator. */
const identityMember={id:1,nazwa:"Test",[IDENTITY_FIELD]:{version:1,approved:true,memberId:"1",assetKey:"arczi",restoreRevision:null}};
const identityBattle=id=>({id,nazwa:"Fixture "+id,data:"2026-12-01T10:00:00Z",gracze:[{nazwa:"Test",obrazenia:100,tarcze:0,poziom:100,bylNaWalce:null}]});
async function identitySeed(){
 let d={...main,czlonkowie:[identityMember],walki:[]};
 for(const id of ["identity-a","identity-b"]){
  const w=identityBattle(id),approval=confirmWarIdentityReview(prepareWarIdentityReview(d,w,true),["1"],true);
  d={...d,...(await planLabAppend(d,w,{},approval)).fields};
 }
 await setDoc(mainRef,d);return d;
}
test("IDENTITIES actual battle edit, delete and undo cannot revive removed evidence",async()=>{
 const d=await identitySeed(),a=d.walki[0],b=d.walki[1];
 const changed={...a,gracze:[{...a.gracze[0],obrazenia:999}]};
 assert.equal(await api.edytujWalkiAtomowo(d.walki,[changed,b]),true);
 let n=await read(mainRef);assert.deepEqual(n[WAR_IDENTITY_FIELD].entries.map(e=>e.battleId),[b.id]);
 assert.equal(await api.edytujWalkiAtomowo(n.walki,[a,b]),true);
 n=await read(mainRef);assert.deepEqual(n[WAR_IDENTITY_FIELD].entries.map(e=>e.battleId),[b.id]);
 assert.equal(await api.edytujWalkiAtomowo(n.walki,[a]),true);
 assert.equal(await api.dodajWalkeAtomowo(b),true);
 assert.equal((await read(mainRef))[WAR_IDENTITY_FIELD],undefined);
});
test("IDENTITIES ordinary append preserves unchanged evidence but cannot revive orphaned proof",async()=>{
 const d=await identitySeed();await setDoc(mainRef,{...d,walki:[d.walki[0]]});
 assert.equal(await api.dodajWalkeAtomowo(d.walki[1]),true);
 assert.deepEqual((await read(mainRef))[WAR_IDENTITY_FIELD].entries,[d[WAR_IDENTITY_FIELD].entries[0]]);
});
test("IDENTITIES ordinary attendance write conservatively drops only affected evidence",async()=>{
 const d=await identitySeed(),w=d.walki[0];
 assert.equal(await api.zapiszObecnoscAtomowo([{walkaId:w.id,dataWalki:w.data,graczNazwa:"Test",expected:null,value:true}]),"ok");
 const n=await read(mainRef);assert.equal(n.walki[0].gracze[0].bylNaWalce,true);
 assert.deepEqual(n[WAR_IDENTITY_FIELD].entries,[d[WAR_IDENTITY_FIELD].entries[1]]);
});
test("IDENTITIES ordinary roster edits retain existing valid portrait, reject replacement and rejoin resurrection",async()=>{
 let d=await identitySeed();
 const proposed={...identityMember,krag:2,[IDENTITY_FIELD]:{...identityMember[IDENTITY_FIELD],assetKey:"bubu"}};
 assert.equal(await api.setStructure("czlonkowie",[proposed],membershipExpectation(d)),true);
 d=await read(mainRef);assert.deepEqual(d.czlonkowie[0][IDENTITY_FIELD],identityMember[IDENTITY_FIELD]);assert.equal(d.czlonkowie[0].krag,2);assert.equal(d[WAR_IDENTITY_FIELD].entries.length,2);
 assert.equal(await api.setStructure("czlonkowie",[{...proposed,nazwa:"Renamed"}],membershipExpectation(d)),true);
 d=await read(mainRef);assert.deepEqual(d.czlonkowie[0][IDENTITY_FIELD],identityMember[IDENTITY_FIELD]);assert.equal(d[WAR_IDENTITY_FIELD],undefined);
 assert.equal(await api.setStructure("czlonkowie",[{id:2,nazwa:"Other"}],membershipExpectation(d)),true);
 d=await read(mainRef);
 assert.equal(await api.setStructure("czlonkowie",[identityMember],membershipExpectation(d)),true);
 assert.equal((await read(mainRef)).czlonkowie[0][IDENTITY_FIELD],undefined);
 assert.equal(await api.setStructure(WAR_IDENTITY_FIELD,{version:1}),false);
});
test("IDENTITIES full, legacy and automatic backup restore remove old bindings and evidence; export retains them",async()=>{
 const d=await identitySeed();assert.equal(await api.zapiszAutoBackup("identity-test"),true);
 const copy=(await backups())[0];assert.deepEqual(copy.data().main[WAR_IDENTITY_FIELD],d[WAR_IDENTITY_FIELD]);
 const exported=await api.pobierzPelnyBackup();assert.deepEqual(exported.main.czlonkowie,d.czlonkowie);
 for(const restore of [()=>api.przywrocPelnyBackup({main:d}),()=>api.przywrocPelnyBackup({dane:d}),()=>api.przywrocAutoBackup(copy.id)]){
  await setDoc(mainRef,d);await restore();const n=await read(mainRef);
  assert.equal(n[WAR_IDENTITY_FIELD],undefined);assert.equal(n.czlonkowie[0][IDENTITY_FIELD],undefined);
  assert.deepEqual(n.walki,d.walki);assert.ok(n.eventImportRestoreRevision);
 }
});
test("IDENTITIES season reset keeps current portraits and clears active battle evidence",async()=>{
 const d=await identitySeed();await api.resetSezonAtomowo("legacy","tester");
 const n=await read(mainRef);assert.deepEqual(n.czlonkowie,d.czlonkowie);assert.deepEqual(n.walki,[]);
 assert.equal(n[WAR_IDENTITY_FIELD],undefined);assert.deepEqual(n.archiwumWalk[0].walki,d.walki);
});

// The same adapter used by the real panel and WalkiView in the isolated browser fixture,
// bound here to the already isolated application's database and its gang/main document.
function identityWriter(getContext=()=>({role:"admin",ready:true})){
 if(process.env.FIRESTORE_EMULATOR_HOST!=="127.0.0.1:8080"||db.app.options.projectId!==project)throw Error("Local demo emulator required.");
 const writer=api.createIdentityAppWriter(getContext);assert.ok(writer);return writer;
}
const identityRequest=(d,memberId,assetKey)=>({key:prepareIdentityAssignment(d,true,"admin").key,memberId,assetKey,confirmed:true});
test("IDENTITIES shared writer commits assignment and revoke; ordinary roster/card changes preserve binding",async()=>{
 const d={...main,walki:[],unrelated:{keep:true}};await setDoc(mainRef,d);
 const writer=identityWriter();
 assert.equal(await writer.save(identityRequest(d,"1","arczi")),true);
 let n=await read(mainRef);assert.deepEqual(n.czlonkowie[0][IDENTITY_FIELD],identityMember[IDENTITY_FIELD]);
 assert.deepEqual(n.posiadane,d.posiadane);assert.deepEqual(n.unrelated,d.unrelated);
 assert.equal(await writer.save(identityRequest(n,"1","arczi")),"bez_zmian");
 assert.equal(await api.setStructure("czlonkowie",[{...n.czlonkowie[0],krag:2}],membershipExpectation(n)),true);
 n=await read(mainRef);assert.deepEqual(n.czlonkowie[0][IDENTITY_FIELD],identityMember[IDENTITY_FIELD]);
 assert.equal(await api.setCardField("posiadane","other",false),true);
 n=await read(mainRef);assert.deepEqual(n.czlonkowie[0][IDENTITY_FIELD],identityMember[IDENTITY_FIELD]);
 assert.equal(await writer.save(identityRequest(n,"1",null)),true);
 assert.equal((await read(mainRef)).czlonkowie[0][IDENTITY_FIELD],undefined);
});
test("IDENTITIES shared writer rejects nonowner UI context and concurrent stale assignment",async()=>{
 const d={...main,walki:[],czlonkowie:[{id:1,nazwa:"Test"},{id:2,nazwa:"Other"}]};await setDoc(mainRef,d);
 const a=identityRequest(d,"1","arczi"),b=identityRequest(d,"2","arczi");
 for(const c of [{role:"zastepca",ready:true},{role:"czlonek",ready:true},{role:"admin",ready:false}]){
  await assert.rejects(identityWriter(()=>c).save(a));assert.deepEqual(await read(mainRef),d);
 }
 const w=identityWriter(),results=await Promise.allSettled([w.save(a),w.save(b)]);
 assert.equal(results.filter(r=>r.status==="fulfilled"&&r.value===true).length,1);
 assert.equal(results.filter(r=>r.status==="rejected").length,1);
 const n=await read(mainRef);assert.equal(n.czlonkowie.filter(m=>m[IDENTITY_FIELD]).length,1);
});
test("IDENTITIES shared writer saves confirmed battle, ordinary deputy append and safe corrections",async()=>{
 const d={...main,czlonkowie:[identityMember],walki:[]};await setDoc(mainRef,d);
 const w=identityBattle("adapter-a"),a=confirmWarIdentityReview(prepareWarIdentityReview(d,w,true),["1"],true);
 const owner=identityWriter(),deputy=identityWriter(()=>({role:"zastepca",ready:true}));
 await assert.rejects(deputy.saveBattle(w,{},a));assert.deepEqual(await read(mainRef),d);
 assert.equal(await owner.saveBattle(w,{},a),true);
 assert.equal(await owner.saveBattle(w,{},a),"bez_zmian");
 assert.equal(await deputy.saveBattle(identityBattle("adapter-b"),{},null),true);
 let n=await read(mainRef);assert.equal(n[WAR_IDENTITY_FIELD].entries.length,1);
 assert.equal(await deputy.attendance([{walkaId:w.id,dataWalki:w.data,graczNazwa:"Test",expected:null,value:true}]),"ok");
 n=await read(mainRef);
 assert.equal(n.walki[0].gracze[0].bylNaWalce,true);
 assert.ok((await readLabIdentityVisual(n,true,true)).battle(n.walki[0],n.walki).winner);
 const next=[{...n.walki[0],wazna:true},n.walki[1]];
 assert.equal(await owner.editBattles(n.walki,next),true);
 n=await read(mainRef);assert.ok((await readLabIdentityVisual(n,true,true)).battle(n.walki[0],n.walki).winner);
 await assert.rejects(owner.editBattles(d.walki,[]));
 const material=[{...n.walki[0],gracze:[{...n.walki[0].gracze[0],obrazenia:999}]},n.walki[1]];
 assert.equal(await owner.editBattles(n.walki,material),true);
 n=await read(mainRef);assert.equal((await readLabIdentityVisual(n,true,true)).battle(n.walki[0],n.walki),null);
});
test("IDENTITIES shared writer historical review keeps results and revoke/reassign cannot revive proofs",async()=>{
 const w=identityBattle("adapter-history"),d={...main,czlonkowie:[identityMember],walki:[w]};await setDoc(mainRef,d);
 const req=confirmWarIdentityReview(prepareLabHistoricalReview(d,w,true),["1"],true),owner=identityWriter();
 await assert.rejects(identityWriter(()=>({role:"zastepca",ready:true})).reviewHistory(w,req));
 assert.equal(await owner.reviewHistory(w,req),"ok");
 let n=await read(mainRef);assert.deepEqual(n.walki,d.walki);
 assert.ok((await readLabIdentityVisual(n,true,true)).battle(n.walki[0],n.walki).winner);
 await assert.rejects(owner.reviewHistory(w,req));
 assert.equal(await owner.save(identityRequest(n,"1",null)),true);
 n=await read(mainRef);assert.equal(n[WAR_IDENTITY_FIELD],undefined);
 assert.equal(await owner.save(identityRequest(n,"1","arczi")),true);
 n=await read(mainRef);assert.equal((await readLabIdentityVisual(n,true,true)).battle(n.walki[0],n.walki),null);
});
test("IDENTITIES shared writer recovery uses actual restored emulator snapshot and never revives history",async()=>{
 const d=await identitySeed(),backup=await api.pobierzPelnyBackup();
 await api.przywrocPelnyBackup(backup);
 const n=await read(mainRef);assert.equal(n[WAR_IDENTITY_FIELD],undefined);assert.equal(n.czlonkowie[0][IDENTITY_FIELD],undefined);
 const review=prepareIdentityRestoreReview(n,backup,true,"admin"),req={key:review.key,memberIds:["1"],confirmed:true};
 assert.equal(review.candidates.length,1);
 await assert.rejects(identityWriter(()=>({role:"zastepca",ready:true})).saveRestore(backup,req));
 const writer=identityWriter();assert.equal(await writer.saveRestore(backup,req),true);
 let restored=await read(mainRef);assert.equal(restored.czlonkowie[0][IDENTITY_FIELD].restoreRevision,n.eventImportRestoreRevision);
 assert.deepEqual(restored.walki,d.walki);assert.equal(restored[WAR_IDENTITY_FIELD],undefined);
 await assert.rejects(writer.saveRestore(backup,req));
 await api.resetSezonAtomowo("legacy","tester");restored=await read(mainRef);
 assert.deepEqual(restored.walki,[]);assert.ok(restored.czlonkowie[0][IDENTITY_FIELD]);assert.equal(restored[WAR_IDENTITY_FIELD],undefined);
});

// Regression for production screenshot: the previous assignment guard rejected any
// growth of a large existing JSON document, even the first small binding.
test("IDENTITIES hotfix: 20 assignments on a large existing document, history, new battle and revoke",async()=>{
 // The gang holds 20 players at most, the catalog may hold more.
 const assetKeys=ASSET_KEYS.slice(-20),members=assetKeys.map((_,i)=>({id:i+1,nazwa:i?"Fixture "+i:"Test"}));
 const w=identityBattle("large-history"),d={...main,czlonkowie:members,walki:[w],fixturePadding:"x".repeat(760*1024)};
 await setDoc(mainRef,d);assert.ok(labDocumentBytes(d)>700*1024);
 const writer=identityWriter();let n=await read(mainRef);
 for(let i=0;i<assetKeys.length;i++){
  assert.equal(await writer.save(identityRequest(n,String(i+1),assetKeys[i])),true);
  n=await read(mainRef);
 }
 assert.equal(n.czlonkowie.filter(m=>m[IDENTITY_FIELD]).length,20);
 assert.ok(identityMetadataBytes(n)<10000);
 assert.deepEqual(n.walki,d.walki);assert.deepEqual(n.posiadane,d.posiadane);assert.deepEqual(n.duplikaty,d.duplikaty);assert.equal(n.fixturePadding,d.fixturePadding);
 assert.equal(await writer.reviewHistory(w,confirmWarIdentityReview(prepareLabHistoricalReview(n,w,true),["1"],true)),"ok");
 n=await read(mainRef);assert.ok((await readLabIdentityVisual(n,true,true)).battle(w,n.walki).winner);
 const next=identityBattle("large-new");
 assert.equal(await writer.saveBattle(next,{},confirmWarIdentityReview(prepareWarIdentityReview(n,next,true),["1"],true)),true);
 n=await read(mainRef);assert.equal(n[WAR_IDENTITY_FIELD].entries.length,2);
 assert.equal(await writer.save(identityRequest(n,"1",null)),true);
 n=await read(mainRef);assert.equal(n.czlonkowie[0][IDENTITY_FIELD],undefined);assert.equal(n[WAR_IDENTITY_FIELD],undefined);
 assert.deepEqual(n.walki,[w,next]);assert.equal(n.fixturePadding,d.fixturePadding);
});
test("IDENTITIES hotfix: explicit backup graphic recovery on a large document preserves unrelated data",async()=>{
 const d={...main,czlonkowie:[{id:1,nazwa:"Test"}],walki:[],eventImportRestoreRevision:"large-restored",fixturePadding:"x".repeat(760*1024)};
 const backup={main:{czlonkowie:[identityMember]}};
 await setDoc(mainRef,d);
 const review=prepareIdentityRestoreReview(d,backup,true,"admin");
 assert.equal(review.candidates.length,1);
 const writer=identityWriter();
 assert.equal(await writer.saveRestore(backup,{key:review.key,memberIds:["1"],confirmed:true}),true);
 const n=await read(mainRef);
 assert.equal(n.czlonkowie[0][IDENTITY_FIELD].restoreRevision,"large-restored");assert.equal(n.czlonkowie[0][IDENTITY_FIELD].assetKey,"arczi");
 assert.deepEqual(n,{...d,czlonkowie:n.czlonkowie});
});

test("IDENTITIES 1.0.2 auto import uses transaction snapshot, preserves results and rejects a stale roster",async()=>{
 const d={...main,czlonkowie:[identityMember,{id:2,nazwa:"Other"}],walki:[],fixturePadding:"x".repeat(760*1024)};
 const w=identityBattle("auto-import");w.gracze[0].nazwaOCR="™FAM™Test";
 w.gracze.push({nazwa:"Other",nazwaOCR:"OCR typo",obrazenia:7,tarcze:0,memberId:"2",identityManualMemberId:"2",duplikatOdczytu:true});
 await setDoc(mainRef,d);
 const a=automaticWarIdentityConfirmation(prepareAutomaticWarIdentityReview(d,w,true,newBattleIdentityRosterKey(d,true)));
 assert.deepEqual(a.memberIds,["1","2"]);
 await assert.rejects(identityWriter(()=>({role:"zastepca",ready:true})).saveBattle(w,{},a));
 const changed={...d,czlonkowie:[identityMember,{id:3,nazwa:"Other"}]};
 await setDoc(mainRef,changed);await assert.rejects(identityWriter().saveBattle(w,{},a));assert.deepEqual(await read(mainRef),changed);
 await setDoc(mainRef,d);assert.equal(await identityWriter().saveBattle(w,{},a),true);
 const n=await read(mainRef);assert.deepEqual(n.walki,[w]);assert.equal(n.fixturePadding,d.fixturePadding);assert.equal(n[WAR_IDENTITY_FIELD].entries[0].rows.length,2);
 assert.ok((await readLabIdentityVisual(n,true,true)).battle(w,n.walki).winner);
});


// READBACK LAB: actual Web SDK, active listeners and independent Lite RPC.
// Never inject stale snapshots or write real player data. A race not observed
// is reported as such, not counted as reproduction.
function incidentReadbackFixture(){
 const f=guardLabFixture(),transitions=[
  ...Array.from({length:50},()=>["BRAK","POSIADA"]),
  ...Array.from({length:48},()=>["POSIADA","DUPLIKAT"]),
  ...Array.from({length:26},()=>["DUPLIKAT","BRAK"]),
  ...Array.from({length:15},()=>["DUPLIKAT","POSIADA"]),
  ...Array.from({length:12},()=>["POSIADA","BRAK"]),
  ...Array.from({length:2},()=>["BRAK","DUPLIKAT"])
 ];
 f.event.posiadaneEvent={};f.event.duplikatyEvent={};
 const confirmedLosses=[];let n=0;
 // Spread transitions across 19 members, avoid an impossible full album.
 for(let j=0;j<63;j++)for(const p of f.scan.gracze){
  const d=p.talie[Math.floor(j/9)],k=d.karty[j%9];
  const [before,after]=transitions[n++]||["BRAK","BRAK"];
  const key=p.id+"_"+d.talia_id+"_"+k.nazwa;
  if(before!=="BRAK")f.event.posiadaneEvent[key]=true;
  if(before==="DUPLIKAT")f.event.duplikatyEvent[key]=true;
  if(p.runEvent===1&&((before!=="BRAK"&&after==="BRAK")||(before==="DUPLIKAT"&&after!=="DUPLIKAT")))confirmedLosses.push(key);
  k.status=after;
 }
 for(const p of f.scan.gracze){
  for(const d of p.talie){const values=d.karty.map(k=>k.status);for(const fr of d.precision.klatki)for(const prop of ["glowny","glowny_surowy","kontrolny","statusy"])fr[prop]=[...values];}
  const count=p.talie.flatMap(d=>d.karty).filter(k=>k.status!=="BRAK").length;
  p.licznikEvent=p.licznikEvent_po=p.odczytane=count;
  for(const a of [p.album_przed,p.album_po])for(const fr of a.klatki)fr.odczyt=[p.runEvent,count];
 }
 Object.assign(f.scan.katalog_przed,structuredClone({posiadaneEvent:f.event.posiadaneEvent,duplikatyEvent:f.event.duplikatyEvent}));
 return {...f,selection:{ids:f.ids,confirmedLosses}};
}
test("READBACK LAB cold cache without existing listeners", {timeout:30000}, async()=>{
 const {initializeApp,deleteApp}=await import("firebase/app");
 const {getFirestore,connectFirestoreEmulator,getDocFromCache,runTransaction}=await import("firebase/firestore");
 const coldApp=initializeApp({projectId:project,apiKey:"fake-key",appId:"1:123:web:test"},"readback-lab-cold-cache");
 const coldDb=getFirestore(coldApp);
 connectFirestoreEmulator(coldDb,"127.0.0.1",8080);
 try{
  // Exercise the previous verifier's exact read sequence on a fresh SDK
  // client without an ongoing snapshot subscription. Record the real error.
  const ref=doc(coldDb,"gang","main");
  const gate=await getDocFromServer(ref);
  assert.equal(gate.metadata.fromCache,false);
  assert.equal(gate.metadata.hasPendingWrites,false);
  const fresh=await runTransaction(coldDb,tx=>tx.get(ref),{maxAttempts:1});
  assert.equal(fresh.exists(),true);
  await assert.rejects(getDocFromCache(ref),error=>{
   console.log("READBACK LAB old cold-cache error",JSON.stringify({code:error.code,message:error.message}));
   return error.code==="unavailable";
  });
 }finally{await deleteApp(coldApp);}
 // Exercise real application imports without installing any external listener.
 for(const kind of ["event","main"]){
  const f=kind==="event"?incidentReadbackFixture():mainGuardFixture(Date.now(),19);
  const approval=kind==="event"?eventImportManifest(f.scan,f.selection):mainApproval(f);
  const manifest=kind==="event"?approval:approval.manifest;
  if(kind==="event")await seedEventImport(f);
  else{await setDoc(mainRef,f.current);await setDoc(eventRef,event);}
  const result=kind==="event"?await api.zapiszSmartImportEvent(f.scan,f.selection,manifest):await guardedMainImport(f,approval);
  assert.equal(result.verification.status,"verified");
  assert.equal(result.verification.mismatches.length,0);
  assert.equal(result.repair,undefined);
  const check=kind==="event"?await api.sprawdzSmartImportEvent(manifest):await api.sprawdzSmartImport(manifest);
  assert.equal(check.status,"verified");
  console.log("READBACK LAB cold import verified",kind);
 }
});

test("READBACK LAB actual import with active listeners and direct server RPC", {timeout:90000}, async()=>{
 const {onSnapshot}=await import("firebase/firestore");
 const {initializeApp,deleteApp,SDK_VERSION}=await import("firebase/app");
 const lite=await import("firebase/firestore/lite");
 const {compareEventImportReadback}=await import("../src/smartImportEvent.mjs");
 const {compareMainImportReadback}=await import("../src/smartImport.mjs");
 const directApp=initializeApp({projectId:project,apiKey:"fake-key",appId:"1:123:web:test"},"readback-lab-direct");
 const directDb=lite.getFirestore(directApp);
 lite.connectFirestoreEmulator(directDb,"127.0.0.1",8080);
 const direct=async path=>(await lite.getDoc(lite.doc(directDb,"gang",path))).data();
 console.log("READBACK LAB SDK",SDK_VERSION);
 const findings=[];
 try{
  for(const kind of ["event","main"])for(let i=0;i<5;i++){
   // Each attempt is independent and uses only emulator documents.
   const f=kind==="event"?incidentReadbackFixture():mainGuardFixture(Date.now(),19);
   const approval=kind==="event"?eventImportManifest(f.scan,f.selection):mainApproval(f);
   const manifest=kind==="event"?approval:approval.manifest;
   if(kind==="event"){assert.equal(manifest.total,182);assert.equal(manifest.slots.length,1197);assert.equal(compareEventImportReadback(manifest,f.main,f.event).mismatches.length,154);await seedEventImport(f);}
   else{await setDoc(mainRef,f.current);await setDoc(eventRef,event);}
   const unsub=[];
   const waitInitial=ref=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error("listener initial timeout")),10000);
    unsub.push(onSnapshot(ref,{includeMetadataChanges:true},snap=>{if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites){clearTimeout(timer);resolve(snap);}},err=>{clearTimeout(timer);reject(err);}));
   });
   try{
    await Promise.all([waitInitial(mainRef),waitInitial(eventRef)]);
    // No mock, hook, sleep or intervening write between commit and GUARD read.
    const r=kind==="event"?await api.zapiszSmartImportEvent(f.scan,f.selection,manifest):await guardedMainImport(f,approval);
    const m=await direct("main"),e=kind==="event"?await direct("event"):null;
    const authoritative=kind==="event"?compareEventImportReadback(manifest,m,e):compareMainImportReadback(manifest,m);
    assert.equal(authoritative.status,"verified");
    // Active listeners may still be catching up. Do not retry until green.
    const recheck=kind==="event"?await api.sprawdzSmartImportEvent(manifest):await api.sprawdzSmartImport(manifest);
    const finding={kind,attempt:i+1,first:r.verification.status,firstDifferences:r.verification.mismatches.length,direct:authoritative.status,recheck:recheck.status,repairOffered:!!r.repair};
    console.log("READBACK LAB",JSON.stringify(finding));findings.push(finding);
   }finally{for(const stop of unsub)stop();}
  }
  console.log("READBACK LAB stale observations",findings.filter(x=>x.first==="mismatch"&&x.direct==="verified").length,"/",findings.length);
  assert.ok(findings.every(x=>x.first==="verified"&&x.firstDifferences===0&&x.recheck==="verified"&&!x.repairOffered));
 }finally{await deleteApp(directApp);}
});


// READBACK LAB: transport-level fault isolation. Hold only incoming Listen
// bytes from the real emulator after initial server snapshots; Commit and
// BatchGetDocuments go straight through. No fabricated snapshots or writes.
test("READBACK LAB controlled Listen transport delay", {timeout:90000}, async()=>{
 const http2=await import("node:http2");
 const {onSnapshot}=await import("firebase/firestore");
 const {initializeApp,deleteApp}=await import("firebase/app");
 const lite=await import("firebase/firestore/lite");
 const {compareEventImportReadback}=await import("../src/smartImportEvent.mjs");
 const {compareMainImportReadback}=await import("../src/smartImport.mjs");
 let hold=false,held=[],heldBytes=0,releaseTimer=null,commitRequests=0,listenRequests=0;
 let holdWrite=false,writeBytes=0;
 const release=()=>{hold=false;holdWrite=false;clearTimeout(releaseTimer);for(const send of held.splice(0))send();};
 const sessions=new Set();
 const proxy=http2.createServer();
 proxy.on("session",session=>{sessions.add(session);session.on("error",()=>{});session.on("close",()=>sessions.delete(session));});
 const upstream=http2.connect("http://127.0.0.1:8080");
 upstream.on("error",err=>console.error("READBACK LAB proxy upstream",err.message));
 proxy.on("stream",(down,headers)=>{
  const path=String(headers[":path"]||"");
  const isListen=/\/Listen(?:\/|$)/.test(path);
  const isWrite=/\/Write(?:\/|$)/.test(path);
  if(isListen)listenRequests++;
  if(/\/Commit(?:\/|$)/.test(path))commitRequests++;
  const up=upstream.request({...headers,":authority":"127.0.0.1:8080"});
  let trailers={};
  const forward=(fn,bytes=0)=>{if((isListen&&hold)||(isWrite&&holdWrite)){if(isListen)heldBytes+=bytes;else writeBytes+=bytes;held.push(fn);}else fn();};
  const alive=()=>!down.destroyed&&!down.closed&&!down.writableEnded;
  down.on("error",()=>up.destroy());
  up.on("error",()=>{if(!down.destroyed)down.destroy();});
  down.on("close",()=>{if(!up.destroyed)up.destroy();});
  down.on("data",chunk=>{if(!up.destroyed&&!up.writableEnded)up.write(chunk);});
  down.on("end",()=>{if(!up.destroyed&&!up.writableEnded)up.end();});
  up.on("response",response=>{
   if(alive())down.respond(response,{waitForTrailers:true});
  });
  down.on("wantTrailers",()=>{if(!down.destroyed&&!down.closed)down.sendTrailers(trailers);});
  up.on("trailers",t=>{trailers=t;});
  up.on("data",chunk=>forward(()=>{if(alive())down.write(chunk);},chunk.length));
  up.on("end",()=>forward(()=>{if(alive())down.end();}));
 });
 await new Promise((resolve,reject)=>{proxy.once("error",reject);proxy.listen(0,"127.0.0.1",resolve);});
 let proxyApi,directApp;
 try{
  const needle=':firebaseConfig);',portNeedle='connectFirestoreEmulator(db, "127.0.0.1", 8080);';
  assert.equal(isolated.split(needle).length,2);
  assert.equal(isolated.split(portNeedle).length,2);
  const local=isolated.replace(needle,':firebaseConfig,"readback-proxy-lab");')
   .replace(portNeedle,'connectFirestoreEmulator(db, "127.0.0.1", '+proxy.address().port+');');
  assert.ok(!local.includes("gang-wymiana"));
  const file=new URL("./firebase-proxy-isolated.generated.mjs",import.meta.url);
  await writeFile(file,'import { connectFirestoreEmulator } from "firebase/firestore";\n'+local);
  try{proxyApi=await import(file.href);}finally{await unlink(file);}
  directApp=initializeApp({projectId:project,apiKey:"fake-key",appId:"1:123:web:test"},"readback-proxy-direct");
  const directDb=lite.getFirestore(directApp);
  lite.connectFirestoreEmulator(directDb,"127.0.0.1",8080);
  const direct=async path=>(await lite.getDoc(lite.doc(directDb,"gang",path))).data();
  for(const kind of ["event","main"]){
   const f=kind==="event"?incidentReadbackFixture():mainGuardFixture(Date.now(),19);
   const approval=kind==="event"?eventImportManifest(f.scan,f.selection):mainApproval(f);
   const manifest=kind==="event"?approval:approval.manifest;
   if(kind==="event")await seedEventImport(f);
   else{await setDoc(mainRef,f.current);await setDoc(eventRef,event);}
   const compare=(m,e)=>kind==="event"?compareEventImportReadback(manifest,m,e):compareMainImportReadback(manifest,m);
   const stops=[],latest={};let notify=()=>{};
   const listen=path=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error("initial listener timeout")),10000);
    stops.push(onSnapshot(doc(proxyApi.db,"gang",path),{includeMetadataChanges:true},snap=>{
     if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites){latest[path]=snap.data();clearTimeout(timer);resolve();notify();}
    },err=>{clearTimeout(timer);reject(err);}));
   });
   try{
    await Promise.all([listen("main"),listen("event")]);
    const baseline=compare(latest.main,latest.event);
    assert.equal(baseline.status,"mismatch");
    if(kind==="event")assert.equal(baseline.mismatches.length,154);
    assert.ok(listenRequests>0,"SDK traffic must pass through the Listen proxy");
    heldBytes=0;const commitsBefore=commitRequests;
    // Safety ceiling only, not a freshness proof. Release as soon as the
    // initial verifier and independent server read return.
    hold=true;releaseTimer=setTimeout(release,8000);
    const result=kind==="event"?await proxyApi.zapiszSmartImportEvent(f.scan,f.selection,manifest):await proxyApi.zapiszSmartImport(f.scan,approval.manifest.changes,approval.manifest.runs,approval);
    const firstHeld=hold;
    const authoritative=compare(await direct("main"),kind==="event"?await direct("event"):null);
    assert.equal(authoritative.status,"verified");
    assert.ok(commitRequests>commitsBefore,"actual commit must cross proxy");
    const stillHeld=hold,bytes=heldBytes;
    const exactOld=JSON.stringify(result.verification.mismatches)===JSON.stringify(baseline.mismatches);
    console.log("READBACK LAB controlled",JSON.stringify({kind,first:result.verification.status,firstDifferences:result.verification.mismatches.length,oldDifferences:baseline.mismatches.length,exactOld,direct:authoritative.status,firstHeld,stillHeld,heldBytes:bytes,repairOffered:!!result.repair}));
    assert.equal(firstHeld&&stillHeld,true,"verification must finish before listener release");
    assert.ok(bytes>0,"real Listen update bytes must be held");
    assert.equal(compare(latest.main,latest.event).status,"mismatch","listener still holds old state");
    assert.equal(result.verification.status,"verified");assert.equal(result.verification.mismatches.length,0);assert.equal(result.repair,undefined);
    release();
    // Require the real listener to observe the new state, not just a timeout.
    await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error("listener did not converge")),10000);
     notify=()=>{if(compare(latest.main,latest.event).status==="verified"){clearTimeout(timer);resolve();}};
     notify();
    });
    const check=kind==="event"?await proxyApi.sprawdzSmartImportEvent(manifest):await proxyApi.sprawdzSmartImport(manifest);
    assert.equal(check.status,"verified");
    console.log("READBACK LAB FIXED stale red",JSON.stringify({kind,status:check.status,heldBytes:bytes,first:result.verification.status}));
    // Reverse race: the listener is still green but another client removes
    // an expected card. An authoritative verifier must NOT hide this error.
    const ref=kind==="event"?eventRef:mainRef;
    const good=await direct(kind),bad=structuredClone(good);
    const slot=manifest.slots.find(c=>c.expected&&bad[kind==="event"?"posiadaneEvent":"posiadane"][c.key]);
    assert.ok(slot);
    delete bad[kind==="event"?"posiadaneEvent":"posiadane"][slot.key];
    delete bad[kind==="event"?"duplikatyEvent":"duplikaty"][slot.key];
    const verify=()=>kind==="event"?proxyApi.sprawdzSmartImportEvent(manifest):proxyApi.sprawdzSmartImport(manifest);
    heldBytes=0;hold=true;releaseTimer=setTimeout(release,8000);
    await setDoc(ref,bad);
    const mismatch=await verify();
    assert.equal(hold,true);assert.ok(heldBytes>0);
    assert.equal(compare(latest.main,latest.event).status,"verified","listener still green");
    assert.equal(mismatch.status,"mismatch");assert.equal(mismatch.mismatches.length,1);assert.equal(mismatch.mismatches[0].key,slot.key);
    console.log("READBACK LAB FIXED stale green",JSON.stringify({kind,status:mismatch.status,differences:mismatch.mismatches.length,heldBytes}));
    release();
    await setDoc(ref,good);
    assert.equal((await verify()).status,"verified");
    // A real local write remains pending while the Write stream is held.
    const pendingRef=doc(proxyApi.db,"gang",kind);
    let resolvePending;
    const pendingSeen=new Promise(r=>{resolvePending=r;});
    const stopPending=onSnapshot(pendingRef,{includeMetadataChanges:true},snap=>{if(snap.metadata.hasPendingWrites)resolvePending();});
    let pendingWrite,timer;
    try{
     writeBytes=0;holdWrite=true;releaseTimer=setTimeout(release,8000);
     pendingWrite=setDoc(pendingRef,{readbackLabPending:true},{merge:true});
     await Promise.race([pendingSeen,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("pending overlay not observed")),5000);})]);
     const pendingReport=await verify();
     assert.equal(holdWrite,true);assert.equal(pendingReport.status,"unavailable");
     console.log("READBACK LAB FIXED pending",JSON.stringify({kind,status:pendingReport.status,writeBytes}));
    }finally{clearTimeout(timer);release();stopPending();if(pendingWrite)await pendingWrite;}
    await setDoc(ref,good);
    assert.equal((await verify()).status,"verified");
    await disableNetwork(proxyApi.db);
    try{assert.equal((await verify()).status,"unavailable");}
    finally{
     // Only EVENT needs another online iteration. Leave MAIN offline for
     // deterministic teardown rather than restarting streams just to close.
     if(kind==="event")await enableNetwork(proxyApi.db);
    }
    console.log("READBACK LAB FIXED offline",kind);
   }finally{release();for(const stop of stops)stop();}
  }
 }finally{
  release();
  // Close the lab-only transport before awaiting SDK shutdown. The proxy
  // owns both HTTP/2 legs; a hanging stream must not keep the server alive.
  console.log("READBACK LAB teardown transport");
  upstream.destroy();
  for(const session of sessions)session.destroy();
  const closed=new Promise((resolve,reject)=>proxy.close(err=>err?reject(err):resolve()));
  async function boundedCleanup(name,fn){
   let timer;
   try{
    await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("READBACK LAB cleanup timeout: "+name)),10000);})]);
    console.log("READBACK LAB teardown complete",name);
   }finally{clearTimeout(timer);}
  }
  const cleanups=await Promise.allSettled([
   boundedCleanup("proxy",()=>closed),
   ...(proxyApi?[boundedCleanup("full SDK",()=>terminate(proxyApi.db))]:[]),
   ...(directApp?[boundedCleanup("Lite app",()=>deleteApp(directApp))]:[])
  ]);
  const errors=cleanups.filter(x=>x.status==="rejected").map(x=>x.reason);
  if(errors.length)throw new AggregateError(errors,"READBACK LAB cleanup failed");
 }
});


test("Login history append preserves existing device records and unrelated fields",async()=>{
 const ref=doc(db,"gang","logi");
 const block={fp:"fixture-block",nick:"Fixture",czas:1,powod:"test"};
 const seed={logi:[{nick:"Fixture",typ:"wejscie",czas:1}],fingerprinty:{Fixture:["fixture-fp"]},zablokowane:[block],other:"preserve"};
 await setDoc(ref,seed);
 const entry={nick:"Fixture",typ:"login",czas:2};
 assert.equal(await api.zapiszLog(entry),true);
 assert.deepEqual(await read(ref),{...seed,logi:[entry,...seed.logi]});
});

test("Concurrent login entries and device block persist without overwriting each other",async()=>{
 const ref=doc(db,"gang","logi");
 await setDoc(ref,{logi:[],fingerprinty:{Fixture:["fixture-fp"]}});
 const entries=[{nick:"FixtureA",typ:"login",czas:1},{nick:"FixtureB",typ:"wejscie",czas:2}];
 assert.deepEqual(await Promise.all([api.zapiszLog(entries[0]),api.zapiszLog(entries[1]),api.zablokujUrządzenie("fixture-block","Fixture","test")]),[true,true,true]);
 const actual=await read(ref);
 assert.deepEqual(actual.logi.slice().sort((a,b)=>a.czas-b.czas),entries);
 assert.equal(actual.zablokowane.length,1);
 assert.equal(actual.zablokowane[0].fp,"fixture-block");
 assert.deepEqual(actual.fingerprinty,{Fixture:["fixture-fp"]});
});

test("Login log cap and idempotent device moderation preserve other fields",async()=>{
 const ref=doc(db,"gang","logi");
 const old=Array.from({length:200},(_,i)=>({nick:"Fixture",czas:i,typ:"wejscie"}));
 await setDoc(ref,{logi:old,fingerprinty:{Fixture:["fixture-fp"]}});
 const entry={nick:"Fixture",typ:"login",czas:201};
 assert.equal(await api.zapiszLog(entry),true);
 assert.deepEqual((await read(ref)).logi,[entry,...old.slice(0,199)]);
 assert.equal(await api.zablokujUrządzenie("fixture-a","Fixture","test"),true);
 assert.equal(await api.zablokujUrządzenie("fixture-a","Fixture","test"),true);
 assert.equal(await api.zablokujUrządzenie("fixture-b","Fixture","test"),true);
 assert.equal((await read(ref)).zablokowane.length,2);
 assert.equal(await api.odblokujUrządzenie("fixture-a"),true);
 const actual=await read(ref);
 assert.deepEqual(actual.zablokowane.map(z=>z.fp),["fixture-b"]);
 assert.deepEqual(actual.logi,[entry,...old.slice(0,199)]);
 assert.deepEqual(actual.fingerprinty,{Fixture:["fixture-fp"]});
});

test("Login log first entry creates only its own field",async()=>{
 const ref=doc(db,"gang","logi");
 const entry={nick:"Fixture",typ:"login",czas:1};
 assert.equal(await api.zapiszLog(entry),true);
 assert.deepEqual(await read(ref),{logi:[entry]});
});


test("Concurrent device unblock and new block preserve the new block",async()=>{
 const ref=doc(db,"gang","logi");
 const block={fp:"fixture-old",nick:"Fixture",czas:1,powod:"test"};
 await setDoc(ref,{logi:[],zablokowane:[block]});
 assert.deepEqual(await Promise.all([api.odblokujUrządzenie("fixture-old"),api.zablokujUrządzenie("fixture-new","Fixture","test")]),[true,true]);
 assert.deepEqual((await read(ref)).zablokowane.map(z=>z.fp),["fixture-new"]);
});

test("Login log diagnostic: direct transaction with SDK network disabled has independently checked outcome",async()=>{
 const ref=doc(db,"gang","logi");
 const seed={logi:[],fingerprinty:{Fixture:["fixture-fp"]}};
 const entry={nick:"Fixture",typ:"login",czas:1};
 await setDoc(ref,seed);
 let committed=false;
 await disableNetwork(db);
 try {
   // Reproduce the original transaction without the connection preflight.
   await runTransaction(db,async tx=>{
     const snap=await tx.get(ref);
     tx.set(ref,{logi:[entry,...snap.data().logi]},{merge:true});
   },{maxAttempts:1});
   committed=true;
 } catch(error) {
   assert.ok(["unavailable","failed-precondition","deadline-exceeded"].includes(error.code),String(error));
 } finally { await enableNetwork(db); }
 const actual=await read(ref);
 assert.deepEqual(actual,committed?{...seed,logi:[entry]}:seed);
 console.log("LOGIN LOG DIAGNOSTIC direct transaction with SDK network disabled:",committed?"server commit confirmed":"rejected; state unchanged");
});

test("Offline login history and block operations report failure without silently changing state",async()=>{
 const ref=doc(db,"gang","logi");
 const seed={logi:[],zablokowane:[{fp:"fixture-old",nick:"Fixture",czas:1,powod:"test"}]};
 await setDoc(ref,seed);
 await disableNetwork(db);
 try {
   assert.equal(await api.zapiszLog({nick:"Fixture",typ:"login",czas:2}),false);
   assert.equal(await api.zablokujUrządzenie("fixture-new","Fixture","test"),false);
   assert.equal(await api.odblokujUrządzenie("fixture-old"),false);
 } finally { await enableNetwork(db); }
 assert.deepEqual(await read(ref),seed);
});


// CALENDAR 2.0 — only isolated emulator data.
const calAdd=(id,typ="card_heist",day="2026-12-01")=>({action:"add",id,typ,day,title:"",note:""});
test("CALENDAR concurrent additions and retry do not overwrite or duplicate",async()=>{
 const existing={id:123,typ:"inne",tekst:"Stary wpis"};
 await setDoc(calendarRef,{eventy:JSON.stringify({"2026-12-01":[existing]}),other:"keep"});
 const a=calAdd("a"),b=calAdd("b","specjalne");
 assert.deepEqual(await Promise.all([api.zmienKalendarz(a,"admin"),api.zmienKalendarz(b,"zastepca")]),[true,true]);
 assert.equal(await api.zmienKalendarz(a,"admin"),true);
 assert.equal((await calendar())["2026-12-01"].length,3);assert.equal((await read(calendarRef)).other,"keep");
 assert.deepEqual((await calendar())["2026-12-01"].find(e=>e.id===123),existing);
});
test("CALENDAR manual edit moves date, protects stale delete",async()=>{
 const a=calAdd("a");await api.zmienKalendarz(a,"admin");
 const entry=(await calendar())[a.day][0],edit={...a,action:"edit",fromDay:a.day,day:"2026-12-02",expected:entry,note:"Nowa"};
 await api.zmienKalendarz(edit,"admin");
 await assert.rejects(api.zmienKalendarz({...a,action:"delete",fromDay:a.day,expected:entry},"admin"),/zmieniło/);
 const saved=(await calendar())[edit.day][0];assert.equal(saved.notatka,"Nowa");assert.equal((await calendar())[a.day],undefined);
 await api.zmienKalendarz({...edit,action:"delete",fromDay:edit.day,expected:saved},"admin");
 assert.deepEqual(await calendar(),{});
});
test("CALENDAR legacy diamond republish same day updates one record and closes without deletion",async()=>{
 await setDoc(mainRef,{...main,aktywnaWymiana:null});
 const existing={id:1,typ:"card_heist",tekst:"Card Heist"};
 await setDoc(calendarRef,{eventy:JSON.stringify({[warsawDay()]:[existing]})});
 const payload={...rozpiska,typWymiany:"diamentowe"};
 assert.equal(await api.zapiszRozpiske(payload,null,"admin"),true);
 const first=(await read(mainRef)).aktywnaWymiana;
 assert.equal(await api.zapiszRozpiske(payload,{id:first.idRozpiski,wersja:0},"admin"),true);
 const second=(await read(mainRef)).aktywnaWymiana,day=warsawDay(),entries=(await calendar())[day];
 assert.equal(entries.length,2);assert.deepEqual(entries[0],existing);
 assert.equal(entries[1].planId,second.idRozpiski);
 await assert.rejects(api.zmienKalendarz({action:"delete",id:entries[1].id,day,fromDay:day,expected:entries[1]},"zastepca"),/Tylko administrator/);
 assert.equal(await api.zapiszRozpiske(null,{id:second.idRozpiski,wersja:0},"admin"),true);
 assert.deepEqual((await calendar())[day],entries);
});
test("CALENDAR admin correction and deletion survive new publication of same cycle; no plan deleted",async()=>{
 await setDoc(mainRef,{...main,aktywnaWymiana:null});
 const payload={...rozpiska,typWymiany:"diamentowe"};
 assert.equal(await api.zapiszRozpiske(payload,null,"admin"),true);
 const first=(await read(mainRef)).aktywnaWymiana,day=warsawDay(),record=(await calendar())[day][0],target=shiftDay(day,-1);
 const edit={action:"edit",id:record.id,typ:record.typ,day:target,fromDay:day,expected:record,note:"Korekta"};
 await assert.rejects(api.zmienKalendarz(edit,"zastepca"),/Tylko administrator/);
 await assert.rejects(api.zmienKalendarz(edit,"czlonek"),/uprawnień/);
 assert.equal(await api.zmienKalendarz(edit,"admin"),true);
 assert.equal((await calendar())[day],undefined);
 assert.deepEqual((await read(mainRef)).aktywnaWymiana,first);
 assert.equal(await api.zapiszRozpiske(payload,{id:first.idRozpiski,wersja:0},"admin"),true);
 const second=(await read(mainRef)).aktywnaWymiana,moved=(await calendar())[target][0];
 assert.equal(moved.id,record.id);assert.equal(moved.planId,second.idRozpiski);assert.equal(moved.publicationDay,day);
 assert.equal(moved.notatka,"Korekta");assert.equal((await calendar())[day],undefined);
 const del={action:"delete",id:moved.id,day:target,fromDay:target,expected:moved};
 await assert.rejects(api.zmienKalendarz({...del,expected:record},"admin"),/zmieniło/);
 assert.equal(await api.zmienKalendarz(del,"admin"),true);
 assert.deepEqual((await read(mainRef)).aktywnaWymiana,second);
 assert.equal(await api.zapiszRozpiske(payload,{id:second.idRozpiski,wersja:0},"admin"),true);
 assert.deepEqual(await calendar(),{});
 assert.equal(readCalendarMeta((await read(calendarRef)).calendarMeta).suppressed[0].cycleDay,record.cycleDay);
});
test("CALENDAR settings and concurrent manual update preserve fields; backup includes correction metadata",async()=>{
 const existing={id:123,typ:"inne",tekst:"Stary wpis"};
 await setDoc(calendarRef,{eventy:JSON.stringify({"2026-12-01":[existing]}),other:"keep"});
 const setting={action:"trustedFrom",trustedFrom:"2026-12-01",expected:null};
 await assert.rejects(api.zmienKalendarz(setting,"zastepca"),/Tylko administrator/);
 await assert.rejects(api.zmienKalendarz(setting),/uprawnień/);
 await Promise.all([api.zmienKalendarz(setting,"admin"),api.zmienKalendarz(calAdd("a"),"zastepca")]);
 const saved=await read(calendarRef);
 assert.equal(saved.other,"keep");assert.equal((await calendar())["2026-12-01"].length,2);
 assert.equal(readCalendarMeta(saved.calendarMeta).trustedFrom,"2026-12-01");
 await assert.rejects(api.zmienKalendarz({...setting,trustedFrom:null},"admin"),/zmieniły/);
 const copy=await api.pobierzPelnyBackup();assert.deepEqual(copy.kalendarz,saved);
 await api.zmienKalendarz({...setting,trustedFrom:null,expected:setting.trustedFrom},"admin");
 await api.przywrocPelnyBackup(copy);
 assert.deepEqual(await read(calendarRef),saved);
});
test("CALENDAR malformed metadata blocks writes, does not overwrite existing events",async()=>{
 await seed();const before=await read(mainRef),saved={eventy:"{}",calendarMeta:"bad"};
 await setDoc(calendarRef,saved);
 await assert.rejects(api.zmienKalendarz(calAdd("a"),"admin"),/ustawienia/);
 assert.equal(await api.zapiszRozpiske({...rozpiska,typWymiany:"diamentowe"},ocz,"admin"),false);
 assert.deepEqual(await read(mainRef),before);assert.deepEqual(await read(calendarRef),saved);
});
test("CALENDAR write denial rolls back publication and archive",async()=>{
 await seed();const before=await read(mainRef);
 await setDoc(calendarRef,{eventy:"{}",testBlockCalendar:true});
 assert.equal(await api.zapiszRozpiske({...rozpiska,typWymiany:"diamentowe"},ocz,"admin"),false);
 assert.deepEqual(await read(mainRef),before);assert.deepEqual(await calendar(),{});
 assert.equal((await getDocFromServer(doc(db,"gang","historia"))).exists(),false);
});
test("CALENDAR malformed data not overwritten, V4 publication rolled back",async()=>{
 const data=v4Data();await setDoc(mainRef,data);await setDoc(calendarRef,{eventy:"broken"});
 const r=await api.zapiszRozpiskeV4(v4Request(data),"admin");
 assert.notEqual(r,true);assert.match(String(r),/Kalendarz/);assert.deepEqual(await read(mainRef),data);
 await assert.rejects(api.zmienKalendarz(calAdd("a"),"admin"),/Kalendarz/);
 assert.equal((await read(calendarRef)).eventy,"broken");
});
test("CALENDAR failed EVENT V4 publication produces no calendar event",async()=>{
 const x=await eventPublicationSeed(),request=await x.build();await setDoc(calendarRef,{eventy:"{}",testBlockCalendar:true});
 const before=await read(mainRef);await assert.rejects(api.zapiszRozpiskeEventV4(request,"tester"));
 assert.deepEqual(await read(mainRef),before);assert.deepEqual(await calendar(),{});assert.equal((await backups()).length,0);
});

// The emulator fixture must deny direct client access to the server-only archive.
// This does not certify the actual production rules.
test("Exchange Intelligence archive denies direct emulator client read, list and write",async()=>{
  const ref=doc(db,"family_exchange_intelligence_v1","synthetic-denied");
  const denied=e=>e?.code==="permission-denied";
  await assert.rejects(getDocFromServer(ref),denied);
  await assert.rejects(getDocs(collection(db,"family_exchange_intelligence_v1")),denied);
  await assert.rejects(setDoc(ref,{schema:2,roundId:"synthetic-denied"}),denied);
});

test("Strategy transaction is admin-only, stale-safe, archived on season reset",async()=>{
 const initial=await read(mainRef);
 const request={role:"admin",mode:"DMG",region:"asia",fromSeasonStart:true,expected:null,expectedRestoreRevision:null};
 await assert.rejects(api.saveWarStrategy({...request,role:"zastepca"}));
 assert.deepEqual(await read(mainRef),initial);
 assert.equal(await api.saveWarStrategy(request),true);
 const current=await read(mainRef),first=current.warStrategyV1;
 assert.equal(first.changes[0].mode,"DMG");assert.equal(first.region,"asia");
 const {warStrategyV1,...rest}=current;assert.deepEqual(rest,initial);
 assert.equal(await api.saveWarStrategy({...request,expected:warStrategyV1}),true);
 assert.deepEqual(await read(mainRef),current);
 await assert.rejects(api.saveWarStrategy({...request,mode:"LVL"}));
 assert.equal(await api.saveWarStrategy({role:"admin",region:"europe",expected:first,expectedRestoreRevision:null}),true);
 const region=(await read(mainRef)).warStrategyV1;assert.equal(region.region,"europe");assert.deepEqual(region.changes,first.changes);
 assert.equal(await api.setStructure("warStrategyV1",null),false);
 const next=await api.resetSezonAtomowo("legacy","tester");
 const reset=await read(mainRef);
 assert.deepEqual(reset.warStrategyV1,{version:1,epoch:next,changes:[],region:"europe"});
 assert.deepEqual(reset.archiwumWalk[0].warStrategyV1,region);
 await assert.rejects(api.saveWarStrategy({...request,mode:"LVL",expected:first}));
});
