import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../src/walkiQuality.js",import.meta.url),"utf8");
const {normNick,dopasujNick,sprawdzPoziom,poziomLiczba,scalGraczy,scalAktywnosc,dolaczAktywnosc,statusAktywnosci,kontrolaWalki,formaPieciu,udzialProcent,poprawPoziomHistoryczny,frekwencjaDane}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
const roster=[{id:1,nazwa:"B4stek"},{id:2,nazwa:"Krime"},{id:3,nazwa:"Nikoś"},{id:4,nazwa:"Tatuś"}];
test("decorated and spaced nicknames match roster",()=>{
  for(const name of ["™FⒶⓌM™b₄sₜek","™ F A M ™ b 4 s t e k","™FAM™B4ste"])assert.equal(dopasujNick(name,roster),"B4stek");
  assert.equal(dopasujNick("™FAM™ⓚⓡⓘⓜⓔ",roster),"Krime");
  assert.equal(dopasujNick("™FAM™Nikos",roster),"Nikoś");
  assert.equal(dopasujNick("Tatus",roster),"Tatuś");
});
test("aliases cannot refer to a replaced member or ambiguous match",()=>{
  const aliases={weird:{id:"2",nazwa:"Krime"}};
  assert.equal(dopasujNick("weird",roster,aliases),"Krime");
  assert.equal(dopasujNick("weird",[{id:2,nazwa:"New"}],aliases),"weird");
  assert.equal(dopasujNick("krime",[...roster,{id:5,nazwa:"KRIME"}]),"krime");
});
test("level readings disagree or are missing, never invent a value",()=>{
  assert.equal(sprawdzPoziom(2607,2607).poziomNiepewny,false);
  assert.deepEqual(sprawdzPoziom(3065,3085),{poziom:3065,poziomOdczyty:[3065,3085],poziomNiepewny:true});
  assert.equal(sprawdzPoziom(null,123).poziomNiepewny,true);
  for(const v of [null,0,"123x",1.5,-1])assert.equal(poziomLiczba(v),null);
});
test("overlap never sums damage twice and conflicting values require review",()=>{
  const g={nazwa:"Krime",obrazenia:7890,tarcze:0,poziom:1899};
  assert.equal(scalGraczy([g,g])[0].obrazenia,7890);
  assert.equal(scalGraczy([g,{...g,obrazenia:7900}])[0].konfliktOdczytu,true);
});
test("activity dedup and evidence classification",()=>{
  const a={nazwa:"Krime",minutTemu:60,poziom:1900,poziomOdczyty:[1900]};
  assert.equal(scalAktywnosc([a,a]).length,1);
  assert.equal(scalAktywnosc([a,{...a,minutTemu:120}])[0].minutTemu,null);
  assert.equal(statusAktywnosci({minutTemu:null},120),"brak_danych");
  assert.equal(statusAktywnosci({minutTemu:60},120),"mozliwa");
  assert.equal(statusAktywnosci({minutTemu:180},120),"brak_oznak");
  const rows=dolaczAktywnosc([{nazwa:"Krime",obrazenia:7890,tarcze:0,poziom:1899}],[a,{nazwa:"B4stek",minutTemu:0,poziom:2607}],120);
  assert.equal(rows[0].bylNaWalce,true);
  assert.equal(rows[0].poziom,1899);
  assert.equal(rows[0].poziomAkt,1900);
  assert.equal(rows[1].bylNaWalce,null);
});
test("completeness and damage shares",()=>{
  const c=kontrolaWalki([{nazwa:"Krime",poziom:1899,obrazenia:10,tarcze:0},{nazwa:"Krime",poziom:1899,obrazenia:10,tarcze:0},{nazwa:"Ghost",poziom:null,obrazenia:null,tarcze:0}],roster);
  assert.deepEqual(c.duplikaty,["Krime"]);
  assert.deepEqual(c.obcy,["Ghost"]);
  assert.deepEqual(c.poziomy,["Ghost"]);
  assert.deepEqual(c.liczby,["Ghost"]);
  assert.equal(c.rozpoznano,1);
  assert.equal(udzialProcent(25,100),25);
});
test("last five observed results compared with season average",()=>{
  const rows=Array.from({length:6},(_,i)=>({data:"2026-11-0"+(i+1),obr:i===0?0:100}));
  assert.equal(formaPieciu(rows).srednia,100);
  assert.ok(Math.abs(formaPieciu(rows).procent-20)<1e-8);
  assert.equal(formaPieciu(rows.slice(0,4)),null);
});

test("Unknown and excused attendance do not count as absences",()=>{
  assert.deepEqual(frekwencjaDane({obecnosciLacznie:2,nieobecnosciLacznie:1,usprawiedliwieniaLacznie:1},6),{byl:2,nieByl:1,usp:1,brak:2,znane:3,procent:67});
  assert.equal(frekwencjaDane({},5).procent,null);
  assert.equal(frekwencjaDane({usprawiedliwieniaLacznie:5},5).procent,null);
});
test("History level changes require explicit verification and preserve other source",()=>{
  const g={nazwa:"Krime",poziom:1899,poziomAkt:1900,poziomNiepewny:true,poziomAktNiepewny:true};
  assert.equal(poprawPoziomHistoryczny(g,{zrodlo:"ranking",wartosc:1901,potwierdzony:false}),g);
  assert.equal(poprawPoziomHistoryczny(g,{zrodlo:"ranking",wartosc:"bad",potwierdzony:true}),g);
  const x=poprawPoziomHistoryczny(g,{zrodlo:"ranking",wartosc:"1901",potwierdzony:true});
  assert.equal(x.poziom,1901);assert.equal(x.poziomNiepewny,false);
  assert.equal(x.poziomAkt,1900);assert.equal(x.poziomAktNiepewny,true);
});
test("Rejoining activity retains manual levels including activity-only rows",()=>{
  const g={nazwa:"Krime",obrazenia:10,tarcze:0,poziom:1899,poziomAkt:1901,poziomAktRecznie:true,poziomAktNiepewny:false};
  const only={nazwa:"B4stek",tylkoAktywnosc:true,poziomAkt:2607,poziomAktRecznie:true};
  const rows=dolaczAktywnosc([g,only],[{nazwa:"Krime",poziom:1800,minutTemu:60},{nazwa:"B4stek",poziom:2601,minutTemu:10}],120);
  assert.equal(rows[0].poziomAkt,1901);assert.equal(rows[0].poziom,1899);
  assert.equal(rows[1].poziomAkt,2607);assert.equal(rows.length,2);
  assert.equal(dolaczAktywnosc(rows,[{nazwa:"Krime",poziom:1800,minutTemu:60}],120).length,1);
});
