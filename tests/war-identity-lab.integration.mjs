// Isolated emulator-only transaction harness. No production config.
import {test,after,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {initializeApp,deleteApp} from "firebase/app";
import {getFirestore,connectFirestoreEmulator,doc,setDoc,getDocFromServer,runTransaction,terminate} from "firebase/firestore";
import {labData,labBattle,approved,labMember,historicallyApproved} from "./war-identity-lab-fixture.mjs";
import {planLabAppend,planLabEdit,planLabAttendance,planLabHistoricalReview,planLabRoster,planLabRestore,planLabReset,readLabIdentityVisual,WAR_IDENTITY_FIELD,labDocumentBytes} from "../src/warIdentityLab.mjs";
if(process.env.FIRESTORE_EMULATOR_HOST!=="127.0.0.1:8080")throw Error("Local emulator required.");
const app=initializeApp({projectId:"demo-family-scanner",apiKey:"fake-key",appId:"1:123:web:identitylab"},"identity-lab");
const db=getFirestore(app);connectFirestoreEmulator(db,"127.0.0.1",8080);
const ref=doc(db,"gang","identity-lab");
const read=async()=> (await getDocFromServer(ref)).data();
const tx=planner=>runTransaction(db,async t=>{const s=await t.get(ref),p=await planner(s.data());if(p.fields)t.update(ref,p.fields);return p.status;});
beforeEach(async()=>setDoc(ref,labData()));
after(async()=>{await terminate(db);await deleteApp(app);});
const seed=async()=>{const d=await read(),w=labBattle(d);await tx(s=>planLabAppend(s,w,{},approved(d,w)));return w;};
const mvp=async()=>{const d=await read(),v=await readLabIdentityVisual(d,true,true);return v.battle(d.walki[0],d.walki)?.winner||null;};
test("LAB emulator atomic append, concurrent retry and distinct uploads",async()=>{const d=await read(),a=labBattle(d,"a"),b=labBattle(d,"b");const results=await Promise.all([tx(s=>planLabAppend(s,a,{},approved(d,a))),tx(s=>planLabAppend(s,a,{},approved(d,a))),tx(s=>planLabAppend(s,b,{},approved(d,b)))]);assert.equal(results.filter(x=>x==="ok").length,2);assert.equal(results.filter(x=>x==="bez_zmian").length,1);const n=await read();assert.equal(n.walki.length,2);assert.equal(n[WAR_IDENTITY_FIELD].entries.length,2);assert.ok(await mvp());});
test("LAB emulator stale roster and approval rollback, plain save available",async()=>{const d=await read(),w=labBattle(d),a=approved(d,w);await tx(s=>planLabRoster(s,s.czlonkowie.map((m,i)=>i?m:{...m,id:777})));const before=await read();await assert.rejects(tx(s=>planLabAppend(s,w,{},a)));assert.deepEqual(await read(),before);await tx(s=>planLabAppend(s,w));assert.equal(await mvp(),null);});
test("LAB emulator concurrent attendance and stale history CAS",async()=>{const w=await seed(),old=await read(),patch=i=>({walkaId:w.id,graczNazwa:w.gracze[i].nazwa,dataWalki:w.data,expected:null,value:true});await Promise.all([tx(s=>planLabAttendance(s,[patch(0)])),tx(s=>planLabAttendance(s,[patch(1)]))]);assert.ok(await mvp());assert.deepEqual((await read()).walki[0].gracze.map(g=>g.bylNaWalce),[true,true,null]);await assert.rejects(tx(s=>planLabEdit(s,old.walki,[])));assert.equal((await read()).walki.length,1);});
test("LAB emulator edits, historical review, delete and undo",async()=>{await seed();let d=await read();const w={...d.walki[0],gracze:d.walki[0].gracze.map((g,i)=>i?g:{...g,obrazenia:2000})};await tx(s=>planLabEdit(s,d.walki,[w]));assert.equal(await mvp(),null);d=await read();await tx(s=>planLabHistoricalReview(s,w,historicallyApproved(d,w)));assert.ok(await mvp());await tx(s=>planLabEdit(s,s.walki,[]));await tx(s=>planLabEdit(s,[],[w]));assert.equal(await mvp(),null);});
test("LAB emulator restore and reset never restore confirmations",async()=>{await seed();const d=await read();await setDoc(ref,planLabRestore(d,d,"fresh"));assert.equal(await mvp(),null);assert.deepEqual((await read())[WAR_IDENTITY_FIELD].entries,[]);await tx(s=>planLabReset(s));assert.deepEqual((await read()).walki,[]);});
test("LAB emulator legacy mutation never renews evidence; roster removal invalidates",async()=>{await seed();const d=await read();await setDoc(ref,{...d,walki:[{...d.walki[0],gracze:d.walki[0].gracze.map((g,i)=>i?g:{...g,obrazenia:2000})}]});assert.equal(await mvp(),null);await tx(s=>planLabRoster(s,s.czlonkowie.slice(1)));assert.deepEqual((await read())[WAR_IDENTITY_FIELD].entries,[]);});
test("LAB emulator compact season storage measurement and readback",async()=>{let next={...labData(),czlonkowie:Array.from({length:19},(_,i)=>labMember(i))};for(let i=0;i<100;i++){const w=labBattle(next,"season-"+i);next={...next,...(await planLabAppend(next,w,{},approved(next,w))).fields};}const bytes=labDocumentBytes(next);console.log("MVP IDENTITY LAB synthetic season: 100 battles x 19 rows; JSON bytes "+bytes);assert.ok(bytes<700*1024);await setDoc(ref,next);const back=await read();assert.deepEqual(back,next);assert.equal(back[WAR_IDENTITY_FIELD].entries.length,100);});

test("LAB historical concurrent different approvals conflict; unrelated battle remains intact",async()=>{
 const d=await read(),a=labBattle(d,"history-a"),b=labBattle(d,"history-b");
 await tx(s=>planLabAppend(s,a));await tx(s=>planLabAppend(s,b,{},approved(d,b)));
 const before=await read(),x=historicallyApproved(before,a,["900001"]),y=historicallyApproved(before,a,["900002"]);
 const results=await Promise.allSettled([tx(s=>planLabHistoricalReview(s,a,x)),tx(s=>planLabHistoricalReview(s,a,y))]);
 assert.equal(results.filter(r=>r.status==="fulfilled").length,1);assert.equal(results.filter(r=>r.status==="rejected").length,1);
 const n=await read();assert.deepEqual(n.walki,before.walki);
 assert.deepEqual(n[WAR_IDENTITY_FIELD].entries.find(e=>e.battleId===b.id),before[WAR_IDENTITY_FIELD].entries.find(e=>e.battleId===b.id));
 assert.equal(n[WAR_IDENTITY_FIELD].entries.find(e=>e.battleId===a.id).rows.length,1);
});

test("LAB historical emulator rejects stale roster, changed battle and restore without partial writes",async()=>{
 const base=await read(),w=labBattle(base,"history-stale"),legacy={...base,walki:[w]},a=historicallyApproved(legacy,w,["900001"]);
 for(const change of [
  async()=>tx(s=>planLabRoster(s,s.czlonkowie.map((m,i)=>i?m:{...m,id:777}))),
  async()=>tx(s=>planLabEdit(s,s.walki,[{...w,wygrana:false}])),
  async()=>setDoc(ref,planLabRestore(legacy,legacy,"restored-fixture"))
 ]){
  await setDoc(ref,legacy);await change();const before=await read();
  await assert.rejects(tx(s=>planLabHistoricalReview(s,w,a)));
  assert.deepEqual(await read(),before);
 }
});
test("LAB historical emulator concurrent reviews of distinct battles both survive",async()=>{
 const d=await read(),a=labBattle(d,"history-a"),b=labBattle(d,"history-b"),legacy={...d,walki:[a,b]};
 await setDoc(ref,legacy);
 const approvals=[historicallyApproved(legacy,a,["900001"]),historicallyApproved(legacy,b,["900002"])];
 await Promise.all([tx(s=>planLabHistoricalReview(s,a,approvals[0])),tx(s=>planLabHistoricalReview(s,b,approvals[1]))]);
 const n=await read();assert.deepEqual(n.walki,legacy.walki);
 assert.equal(n[WAR_IDENTITY_FIELD].entries.length,2);
 assert.equal(n[WAR_IDENTITY_FIELD].entries.find(e=>e.battleId===a.id).rows[0].memberId,"900001");
 assert.equal(n[WAR_IDENTITY_FIELD].entries.find(e=>e.battleId===b.id).rows[0].memberId,"900002");
});
