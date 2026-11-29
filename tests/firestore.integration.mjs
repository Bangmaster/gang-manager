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
