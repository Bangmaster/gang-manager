import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const src=await readFile(new URL("../src/gangiClassicLogika.js",import.meta.url),"utf8");
const L=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
const shot=(data,rows)=>({data,ts:Date.parse(data+"T12:00:00Z"),moc:rows.reduce((s,r)=>s+r[1],0),liczba:rows.length,gracze:rows.map(([n,l],i)=>({m:i+1,n,l}))});
const gang=(...s)=>({id:"g",nazwa:"G",snapshoty:s});
const base=["Filar",4000];
const run=(a,b,from="2026-12-01",to="2026-12-04")=>L.porownaj(shot(from,[base,...a]),shot(to,[base,...b]));
const pair=r=>r.zmiany.filter(z=>z.nick!=="Filar").map(z=>[z.nickPoprzedni,z.nick,z.delta,z.pewne]);

test("A similar nick with a lower level is another account, never a negative gain",()=>{
 for(const old of ["Martur","Martur1","Martur04"]){
  const r=run([[old,3102]],[["Martur2",1929]]);
  assert.deepEqual(pair(r),[]);
  assert.deepEqual(r.konta,[{nick:"Martur2",nickPoprzedni:old,m:2,bylo:3102,jest:1929}]);
  assert.deepEqual(r.nowi,[{n:"Martur2",l:1929,m:2,konto:true}]);
  assert.deepEqual(r.odeszli,[{n:old,l:3102,m:2,konto:true}]);
 }
});
test("Returning to the big account adds nothing to gang growth, over two days or a month",()=>{
 for(const to of ["2026-12-03","2026-12-29"]){
  const r=run([["Martur2",1929]],[["Martur",3110]],"2026-12-01",to);
  assert.deepEqual(pair(r),[]);assert.equal(r.konta.length,1);
 }
 const w=L.wzrostOrganiczny(gang(shot("2026-12-01",[base,["Martur2",1929]]),shot("2026-12-03",[base,["Martur",3110]])),null);
 assert.equal(w.delta,0);
});
test("After the switch the new account grows normally; the full period keeps the note",()=>{
 const a=shot("2026-12-01",[["Martur",3102]]),b=shot("2026-12-30",[["Martur2",1929]]),c=shot("2027-01-01",[["Martur2",1960]]),g=gang(a,b,c);
 assert.equal(L.porownaj(b,c).zmiany[0].delta,31);
 assert.equal(L.wzrostOrganiczny(g,null).delta,31);
 assert.equal(L.porownaj(a,c).konta.length,1);
 const step=L.krokiOrganiczne(g,null)[0];
 assert.equal(step.org+step.mocNowych-step.mocOdeszlych,step.deltaMoc);
 assert.deepEqual(L.przyrostyGraczy(g,null).nowi,["martur2"]);
});
test("OCR typos with a possible level change stay joined and certain",()=>{
 assert.deepEqual(pair(run([["Krystian",1995]],[["Krystlan",2016]])),[["Krystian","Krystlan",21,true]]);
 assert.deepEqual(pair(run([["Krystian",1995]],[["Krystlan",2245]])),[["Krystian","Krystlan",250,true]]);
 assert.deepEqual(pair(run([["™FAM™Tatuś",2691]],[["™FAM™Tatus1",3331]],"2026-12-04","2027-01-01")),[["™FAM™Tatuś","™FAM™Tatus1",640,true]]);
});
test("Identical nicks keep the historical behaviour",()=>{
 assert.deepEqual(pair(run([["Martur",3102]],[["Martur",1929]])),[["Martur","Martur",-1173,true]]);
});
test("A possible match wins over an account switch and a shared gang tag is not a similar nick",()=>{
 const r=run([["Martur",3102],["Martuer2",1900]],[["Martur2",1929]]);
 assert.deepEqual(pair(r),[["Martuer2","Martur2",29,true]]);assert.equal(r.konta.length,0);
 const t=run([["™FAM™Kasia",1588]],[["™FAM™Maja",900]]);
 assert.equal(t.konta.length,0);assert.equal(t.odeszli[0].konto,false);assert.equal(t.nowi[0].konto,false);
});
test("Import still warns about a drop, also without a date in the preview, and input is untouched",()=>{
 const prev=shot("2026-12-01",[base,["Martur",3102]]),next={moc:5929,liczba:2,gracze:[{m:1,n:"Filar",l:4000},{m:2,n:"Martur2",l:1929}]};
 const before=JSON.stringify([prev,next]),k=L.sprawdzSnapshot(next,prev);
 assert.deepEqual(k.bledy,[]);assert.ok(k.podejrzane.has(2));
 assert.match(k.ostrzezenia.join(),/Martur2: poziom spadł z 3102 \(Martur\) do 1929 — błędny odczyt albo zmiana konta/);
 assert.equal(JSON.stringify([prev,next]),before);
});
