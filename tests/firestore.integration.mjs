import assert from "node:assert/strict";
import { test, after, beforeEach } from "node:test";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { setDoc, getDocFromServer, doc, getDocs, collection, terminate } from "firebase/firestore";

const project = "demo-family-scanner";
if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080") throw new Error("Local Firestore emulator required.");
const src = await readFile(new URL("../src/firebase.js", import.meta.url), "utf8");
const configPattern = /const firebaseConfig = \{[\s\S]*?\};/g;
if ([...src.matchAll(configPattern)].length !== 1 || src.split("export const db = getFirestore(app);").length !== 2) throw new Error("Firebase initialization changed; refusing to run.");
const isolated = src.replace(configPattern, 'const firebaseConfig = {projectId:"demo-family-scanner",apiKey:"fake-key",appId:"1:123:web:test"};')
  .replace("export const db = getFirestore(app);", 'export const db = getFirestore(app);\nconnectFirestoreEmulator(db, "127.0.0.1", 8080);');
if (isolated.includes("gang-wymiana")) throw new Error("Production configuration remains in test module.");
const temp = new URL("./firebase-isolated.generated.mjs", import.meta.url);
await writeFile(temp, 'import { connectFirestoreEmulator } from "firebase/firestore";\n'+isolated);
let api;
try { api = await import(temp.href); } finally { await unlink(temp); }
const db = api.db;
const mainRef = doc(db,"gang","main"), eventRef = doc(db,"gang","event");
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
  assert.deepEqual(await read(mainRef),main);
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
  assert.deepEqual(Object.keys(exported).sort(),["chat","event","historia","kalendarz","main","taktyka"]);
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
test("Stale history edit does not erase new battle",async()=>{
  await api.dodajWalkeAtomowo({id:"new",gracze:[{nazwa:"Test",obrazenia:1,tarcze:0}]});
  assert.equal(await api.edytujWalkiAtomowo(main.walki,[]),"konflikt");
  assert.equal((await read(mainRef)).walki.length,2);
  const current=(await read(mainRef)).walki;
  assert.equal(await api.edytujWalkiAtomowo(current,[]),true);
  assert.deepEqual((await read(mainRef)).walki,[]);
});
