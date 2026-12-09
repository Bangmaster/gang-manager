import test from "node:test";
import assert from "node:assert/strict";
import {createAttendanceQueue,applyAttendancePatches,attendanceKey,nextAttendance} from "../src/walkiAttendance.mjs";
const initial=()=>[{id:"fixture",data:"date",gracze:Array.from({length:20},(_,i)=>({nazwa:"P"+i,bylNaWalce:null,poziom:i,statusAktywnosci:"mozliwa"}))}];
const p=(i,expected,value)=>({walkaId:"fixture",graczNazwa:"P"+i,dataWalki:"date",expected,value});
function clock(){
  let id=0;const tasks=new Map();
  return {schedule(fn,ms){tasks.set(++id,{fn,ms});return id;},cancel(i){tasks.delete(i);},run(ms){for(const [i,t] of [...tasks])if(t.ms===ms){tasks.delete(i);t.fn();}},size:()=>tasks.size};
}
const tick=async()=>{await Promise.resolve();await Promise.resolve();};
test("attendance patches preserve unrelated edits, reject conflict atomically and allow exact retry",()=>{
  const base=initial();const other={id:"other",gracze:[]};base.push(other);
  const a=applyAttendancePatches(base,[p(0,null,true),p(1,null,false)]);
  assert.equal(a.status,"ok");assert.equal(a.walki[1],other);assert.equal(base[0].gracze[0].bylNaWalce,null);
  assert.equal(a.walki[0].gracze[0].statusAktywnosci,"mozliwa");
  assert.equal(applyAttendancePatches(a.walki,[p(0,null,false),p(1,false,"U")]).status,"konflikt");
  assert.equal(applyAttendancePatches(a.walki,[p(0,null,true)]).changed,false);
  assert.equal(applyAttendancePatches([], [p(0,null,true)]).status,"konflikt");
  assert.equal(applyAttendancePatches(base,[p(0,null,true),p(0,null,false)]).status,"blad");
  assert.deepEqual([undefined,true,false,"U"].map(nextAttendance),[true,false,"U",null]);
});
test("20 immediate clicks batch into one write, ACK overlay survives delayed snapshot",async()=>{
  const c=clock(),calls=[],dirty=[];let server=initial(),resolve;
  const q=createAttendanceQueue({...c,onDirty:v=>dirty.push(v),save:patches=>{calls.push(patches);return new Promise(r=>{resolve=()=>{server=applyAttendancePatches(server,patches).walki;r("ok");};});}});
  q.sync(server);
  for(let i=0;i<20;i++)assert.equal(q.toggle("fixture","P"+i),true);
  assert.equal(q.snapshot().overlay.size,20);assert.equal(calls.length,0);assert.equal(q.isBusy(),true);
  c.run(180);assert.equal(calls.length,1);assert.equal(calls[0].length,20);resolve();await tick();
  assert.equal(q.snapshot().overlay.size,20);q.sync(initial());assert.equal(q.snapshot().overlay.size,20);
  q.sync(server);assert.equal(q.isBusy(),false);assert.equal(q.snapshot().overlay.size,0);assert.equal(dirty.at(-1),false);
});
test("click during in-flight batch uses desired state, not stale snapshot",async()=>{
  const c=clock(),calls=[];let server=initial(),resolve;
  const q=createAttendanceQueue({...c,save:patches=>{calls.push(patches);return new Promise(r=>{resolve=()=>{server=applyAttendancePatches(server,patches).walki;r("ok");};});}});
  q.sync(server);q.toggle("fixture","P0");c.run(180);
  q.toggle("fixture","P0");q.toggle("fixture","P1");
  assert.equal(q.snapshot().overlay.get(attendanceKey("fixture","P0")).value,false);
  resolve();await tick();c.run(180);assert.equal(calls.length,1);
  q.sync(server);c.run(180);assert.equal(calls.length,2);
  assert.deepEqual(calls[1],[p(0,true,false),p(1,null,true)]);
  resolve();await tick();q.sync(server);assert.equal(q.isBusy(),false);
  assert.deepEqual(server[0].gracze.slice(0,2).map(g=>g.bylNaWalce),[false,true]);
});
test("network failure retains exact flight, retries and conflict requires review",async()=>{
  const c=clock(),calls=[];let result="blad",server=initial();
  const q=createAttendanceQueue({...c,save:async patches=>{calls.push(patches);if(result==="ok")server=applyAttendancePatches(server,patches).walki;return result;}});
  q.sync(server);q.toggle("fixture","P0");c.run(180);await tick();
  assert.equal(q.snapshot().error,"blad");assert.equal(q.isBusy(),true);assert.equal(q.toggle("fixture","P1"),false);
  result="ok";q.retry();c.run(180);await tick();assert.deepEqual(calls[0],calls[1]);q.sync(server);assert.equal(q.isBusy(),false);
  result="konflikt";q.toggle("fixture","P1");c.run(180);await tick();assert.equal(q.snapshot().error,"konflikt");
  q.retry();c.run(180);assert.equal(calls.length,3);q.discard();assert.equal(q.isBusy(),false);
});
test("net zero clicks do not write; ACK timeout reports synchronization uncertainty",async()=>{
  const c=clock();let calls=0;const q=createAttendanceQueue({...c,save:async()=>{calls++;return "ok";}});
  q.sync(initial());for(let i=0;i<4;i++)q.toggle("fixture","P0");c.run(180);assert.equal(calls,0);assert.equal(q.isBusy(),false);
  q.toggle("fixture","P0");c.run(180);await tick();assert.equal(q.isBusy(),true);
  c.run(15000);assert.equal(q.isBusy(),false);assert.match(q.snapshot().warning,/potwierdzony/);
});

test("queued edits wait for snapshot; synchronization timeout retains them for explicit review",async()=>{
  const c=clock(),calls=[];
  const q=createAttendanceQueue({...c,save:async ps=>{calls.push(ps);return "ok";}});
  q.sync(initial());q.toggle("fixture","P0");c.run(180);await tick();
  q.toggle("fixture","P1");c.run(180);assert.equal(calls.length,1);
  c.run(15000);assert.equal(q.snapshot().error,"konflikt");assert.equal(q.snapshot().overlay.get(attendanceKey("fixture","P1")).value,true);
  assert.equal(q.isBusy(),true);q.discard();assert.equal(q.isBusy(),false);
});
test("duplicate player and changed battle identity reject without changing inputs",()=>{
  const base=initial();const dup={...base[0],gracze:[...base[0].gracze,base[0].gracze[0]]};
  assert.equal(applyAttendancePatches([dup],[p(0,null,true)]).status,"konflikt");
  assert.equal(applyAttendancePatches([{...base[0],data:"new"}],[p(0,null,true)]).status,"konflikt");
  assert.equal(applyAttendancePatches([...base,base[0]],[p(0,null,true)]).status,"konflikt");
  assert.equal(base[0].gracze[0].bylNaWalce,null);
});
