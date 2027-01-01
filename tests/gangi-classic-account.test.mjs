import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../src/gangiClassicLogika.js";
import {zdjeciaZNickami} from "../src/gangiNicki.mjs";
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
// Invented roster with the reported OCR fault: the tag sign is misread for everybody and the gang name ending is glued on for some.
const HERO=[["Tytan",5544],["Rumcajs83",2948],["Worma",2761],["Sajgon",2721],["TSIMOY",2713],["GRkanas",1257],["GRtomas",916],["💀Aηábẹla💀",3160],["Morgana",2778]];
const READ=[["HeⓅTytan",6100],["HeⓅnes Rumcajs83",3565],["HeⓅnes Worma",3400],["HeⓅnes Sajgon",3213],["HeⓅnes TΣIMOY",3349],["HeⓅnes GRkanas",2217],["HeⓅnes GRtomas",2188],["HeⓅnes ☠️AηáBẹla☠️",3647],["HeⓅnes Nowik",3092]];
test("A misread gang tag no longer turns the same players into departures and newcomers; stored photos stay as they were",()=>{
 const g={id:"h",nazwa:"HeⓇnes",snapshoty:[shot("2026-12-04",HERO.map(([n,l])=>["HeⓇ"+n,l])),shot("2027-01-01",READ)]},before=JSON.stringify(g);
 const [a,b]=zdjeciaZNickami(g),r=L.porownaj(a,b);
 assert.deepEqual(r.nowi.map(x=>x.n),["Nowik"]);assert.deepEqual(r.odeszli.map(x=>x.n),["Morgana"]);assert.equal(r.konta.length,0);
 const gain=Object.fromEntries(r.zmiany.map(z=>[z.nick,z.delta]));
 assert.equal(gain.GRtomas,1272);assert.equal(gain.TSIMOY,636);assert.ok(r.zmiany.every(z=>z.pewne));
 const w=L.wzrostOrganiczny(g,null);assert.equal(w.delta,r.zmiany.reduce((t,z)=>t+z.delta,0));assert.equal(w.delta+3092-2778,w.deltaMoc);
 assert.equal(JSON.stringify(g),before);
});
test("An account switch is still named when only one nick has the tag, also for an identical nick, and fast growth under a typo is not a switch",()=>{
 const t=[["™FAM™Tatuś",3000],["™FAM™Bubu",2900],["™FAM™Szumi",2800]];
 const konta=(x,y)=>{const [a,b]=zdjeciaZNickami(gang(shot("2027-01-01",[...t,x]),shot("2027-01-03",[...t,y])));const r=L.porownaj(a,b);assert.ok(r.zmiany.every(z=>z.delta>=0));return r.konta.map(k=>[k.nickPoprzedni,k.nick]);};
 assert.deepEqual(konta(["Martur2",1960],["™FAM™Martur",3110]),[["Martur2","Martur"]]);
 assert.deepEqual(konta(["™FAM™Martur",3102],["Martur",1929]),[["Martur","Martur (2)"]]);
 assert.deepEqual(pair(run([["GRthomas",916]],[["GRthornas",2188]],"2026-12-04","2027-01-01")),[["GRthomas","GRthornas",1272,true]]);
});
