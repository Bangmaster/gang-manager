import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../src/walkiQuality.js",import.meta.url),"utf8");
const {normNick,dopasujNick,sprawdzPoziom,poziomLiczba,scalGraczy,scalAktywnosc,dolaczAktywnosc,statusAktywnosci,kontrolaWalki,formaPieciu,udzialProcent,poprawPoziomHistoryczny,frekwencjaDane,jednaLiterowka,dopasujDrugiOdczyt,kontrolaPoziomu,opisPoziomu,obszarPoziomow,sugestiaNicku,odczytyAktywnosci,przygotujGraczaDoZapisu,aktywnoscDane}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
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
  assert.equal(rows[0].statusAktywnosci,"mozliwa");
  assert.equal(rows[0].poziom,1899);
  assert.equal(rows[0].poziomAkt,1900);
  assert.equal(rows[1].bylNaWalce,true);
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

test("Regression from supplied battle screens: brime and Zieluu",()=>{
  const members=[...roster,{id:5,nazwa:"Zielu"},{id:6,nazwa:"Bangmasta"}];
  assert.equal(dopasujNick("™FAM™ⓑⓡⓘⓜⓔ",members),"Krime");
  assert.equal(dopasujNick("™FAM™Zieluu ツ",members),"Zielu");
  assert.equal(dopasujNick("™FAM™Bangmasta",members),"Bangmasta");
});
test("Unique one-edit match; ambiguous and short names remain unresolved",()=>{
  assert.equal(dopasujNick("Bangmsta",[{nazwa:"Bangmasta"}]),"Bangmsta");
  assert.equal(sugestiaNicku("Bangmsta",[{nazwa:"Bangmasta"}]),"Bangmasta");
  assert.equal(dopasujNick("Krime",[{nazwa:"Prime"},{nazwa:"Grime"}]),"Krime");
  assert.equal(dopasujNick("Bubu",[{nazwa:"Buba"}]),"Bubu");
  assert.equal(dopasujNick("Bangmsta",[{nazwa:"Bangmasta"}],{},false),"Bangmsta");
  assert.equal(jednaLiterowka("abcde","abcde"),false);
});
test("Rank reconciliation uses printed positions and anchors, not indexes",()=>{
  const members=[{nazwa:"Kasia"},{nazwa:"Sonny"},{nazwa:"Bangmasta"},{nazwa:"Krime"}];
  const first=[{miejsce:9,nazwa:"Kasia",poziom:1416},{miejsce:11,nazwa:"Sonny",poziom:2635},{miejsce:12,nazwa:"Bangmasta",poziom:2474}];
  const second=[{miejsce:12,nazwa:"?",poziom:2474},{miejsce:9,nazwa:"Kasia",poziom:1416},{miejsce:11,nazwa:"Sonny",poziom:2635}];
  assert.deepEqual(dopasujDrugiOdczyt(first[2],first,second,members),{wartosc:2474,metoda:"miejsce"});
  assert.equal(kontrolaPoziomu(2474,2474,"miejsce").poziomNiepewny,false);
  assert.equal(dopasujDrugiOdczyt(first[2],first,[{...second[0],nazwa:"Krime"},...second.slice(1)],members).metoda,"konflikt");
  assert.equal(dopasujDrugiOdczyt(first[2],first,second.slice(0,2),members).metoda,"brak");
  assert.equal(dopasujDrugiOdczyt(first[2],first,[...second,second[0]],members).metoda,"konflikt");
  assert.equal(dopasujDrugiOdczyt(first[2],first,[{miejsce:13,nazwa:"Bangmasta",poziom:2474}],members).metoda,"konflikt");
});
test("Missing second reading differs from disagreement, using observed levels",()=>{
  const x=kontrolaPoziomu(2474,null,"brak");
  assert.equal(x.poziomPowod,"brak_drugiego");assert.equal(x.poziomNiepewny,true);
  assert.equal(opisPoziomu(x),"Brak drugiego odczytu");
  assert.equal(kontrolaPoziomu(2618,2619).poziomPowod,"rozbieznosc");
  for(const lvl of [2618,2474,1888,1909])assert.equal(kontrolaPoziomu(lvl,lvl).poziomNiepewny,false);
});
test("Rank crop includes left avatar and name columns, bounded output",()=>{
  const a=obszarPoziomow(691,1536);
  assert.equal(a.x,0);assert.equal(a.y,0);assert.equal(a.h,1536);
  assert.ok(a.w>=380&&a.w<691);assert.ok(a.outW>a.w&&a.outH<=3200);
  const b=obszarPoziomow(691,1536,true);assert.equal(b.w,691);
});

test("Fuzzy suggestions never silently pass roster validation or create identity anchors",()=>{
  const members=[{id:1,nazwa:"Bangmasta"},{id:2,nazwa:"Krime"},{id:3,nazwa:"Zielu"}];
  const raw="Bangmsta",name=dopasujNick(raw,members);
  assert.equal(name,raw);
  assert.equal(sugestiaNicku(raw,members),"Bangmasta");
  assert.deepEqual(kontrolaWalki([{nazwa:name,poziom:2474,obrazenia:838190,tarcze:0}],members).obcy,[raw]);
  assert.equal(sugestiaNicku("Brime",members),null);
  assert.equal(dopasujNick("Brime",members),"Krime");
  assert.equal(dopasujNick(raw,members,{bangmsta:{id:"1",nazwa:"Bangmasta"}}),"Bangmasta");
  assert.equal(sugestiaNicku(raw,members,{bangmsta:{id:"1",nazwa:"Bangmasta"}}),null);
});
test("Rejoining preserves original OCR pair and manual value with separate deduplicated history",()=>{
  const g={nazwa:"Krime",obrazenia:10,tarcze:0,poziom:1899,poziomAkt:1901,poziomAktRecznie:true,poziomAktNiepewny:false,poziomAktPierwszy:1900,poziomAktDrugi:1902,poziomAktOdczyty:[1900,1902],poziomAktPowod:"rozbieznosc"};
  const v={nazwa:"Krime",minutTemu:20,...kontrolaPoziomu(1903,1903)};
  const x=dolaczAktywnosc([g],[v],0)[0];
  assert.equal(x.poziomAkt,1901);assert.equal(x.poziomAktNiepewny,false);
  assert.deepEqual(x.poziomAktOdczyty,[1900,1902]);assert.equal(x.poziomAktPierwszy,1900);assert.equal(x.poziomAktDrugi,1902);assert.equal(x.poziomAktPowod,"rozbieznosc");
  assert.equal(x.poziomAktHistoriaOdczytow.length,2);
  assert.deepEqual(dolaczAktywnosc([x],[v],0)[0].poziomAktHistoriaOdczytow,x.poziomAktHistoriaOdczytow);
  assert.deepEqual(dolaczAktywnosc([x],[],0)[0].poziomAktHistoriaOdczytow,x.poziomAktHistoriaOdczytow);
});

test("19 player regression: damage cannot override time threshold",()=>{
  const data=[["MarTur",420],["Fallven",900],["Arczi",180],["Tatuś",3],["Sonny",4],["B4stek",240],["CHMARSONN",120],["Bangmasta",0],["BUBU",38],["Trójkąt71",60],["Szumi",480],["Chupacabra",60],["Krystian",120],["Ponton",180],["Krime",540],["Zielu",180],["Joker",1],["KaY4k",420],["Kasia",120]];
  const rank=data.map(([nazwa])=>({nazwa,obrazenia:nazwa==="MarTur"?9960000:100,tarcze:0}));
  const joined=dolaczAktywnosc(rank,data.map(([nazwa,minutTemu])=>({nazwa,minutTemu})),188);
  assert.deepEqual(aktywnoscDane(joined),{mozliwa:13,brak_oznak:6,brak_danych:0});
  assert.equal(joined[0].obrazenia,9960000);assert.equal(joined[0].statusAktywnosci,"brak_oznak");
  assert.ok(joined.every(g=>g.bylNaWalce===(g.minutTemu<=218)&&g.aktywnoscProg===218));
  const saved=joined.map(g=>przygotujGraczaDoZapisu(g,true));
  assert.deepEqual(aktywnoscDane(saved),aktywnoscDane(joined));assert.equal(saved.filter(g=>g.bylNaWalce===true).length,13);assert.equal(saved.filter(g=>g.bylNaWalce===false).length,6);
});
test("Time boundary and no data are independent of damage and shields",()=>{
  assert.equal(statusAktywnosci({obrazenia:999,tarcze:1,minutTemu:218},188),"mozliwa");
  assert.equal(statusAktywnosci({obrazenia:999,tarcze:1,minutTemu:219},188),"brak_oznak");
  assert.equal(statusAktywnosci({obrazenia:999,tarcze:1,minutTemu:null},188),"brak_danych");
  assert.equal(przygotujGraczaDoZapisu({obrazenia:999,bylNaWalce:true,statusAktywnosci:"mozliwa",minutTemu:0},false).bylNaWalce,null);
  assert.equal(przygotujGraczaDoZapisu({obrazenia:999,statusAktywnosci:"mozliwa",minutTemu:0},false).minutTemu,null);
});

test("confirmed duplicate rank alias never sums or merges mismatching numbers or activity-only rows",async()=>{
 const {polaczPotwierdzonyDuplikatRankingu}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
 const known={nazwa:"Krime",obrazenia:100,tarcze:2,poziom:100},unknown={...known,nazwa:"Krimx",poziom:101};
 const merged=polaczPotwierdzonyDuplikatRankingu([known,unknown],1,"Krime",roster);assert.equal(merged.length,1);assert.equal(merged[0].obrazenia,100);assert.equal(merged[0].poziomNiepewny,true);assert.deepEqual(merged[0].poziomOdczyty,[100,101]);
 for(const row of [{...unknown,obrazenia:101},{...unknown,tarcze:3},{...unknown,tylkoAktywnosc:true},{...unknown,nazwa:"B4stek"}])assert.equal(polaczPotwierdzonyDuplikatRankingu([known,row],1,"Krime",roster),null);
});

test("SMART ATTENDANCE 1.2: automatic statuses from threshold, never damage or missing evidence",()=>{
 const ranking=["A","B","C","D"].map(nazwa=>({nazwa,obrazenia:999,tarcze:1}));
 const evidence=[{nazwa:"A",minutTemu:218},{nazwa:"B",minutTemu:219},{nazwa:"C",minutTemu:null},{nazwa:"E",minutTemu:0},{nazwa:"F",minutTemu:420}];
 const rows=dolaczAktywnosc(ranking,evidence,188);
 assert.deepEqual(rows.map(g=>g.bylNaWalce),[true,false,null,null,true,false]);
 assert.deepEqual(rows.map(g=>przygotujGraczaDoZapisu(g,true).bylNaWalce),[true,false,null,null,true,false]);
 assert.equal(rows[4].tylkoAktywnosc,true);assert.equal(rows[4].obrazenia,0);
 assert.ok(ranking.every(g=>!("bylNaWalce" in g)));
 assert.equal(frekwencjaDane({obecnosciLacznie:1},1).procent,100);
 assert.equal(frekwencjaDane({nieobecnosciLacznie:1},1).procent,0);
 assert.equal(frekwencjaDane({},1).procent,null);
});
test("Rejoining a draft recalculates both indicators; removing activity never saves stale attendance",()=>{
 const rank=[{nazwa:"A",obrazenia:0,tarcze:0},{nazwa:"B",obrazenia:10,tarcze:0}];
 const evidence=[{nazwa:"A",minutTemu:218},{nazwa:"B",minutTemu:219}];
 const first=dolaczAktywnosc(rank,evidence,188);
 assert.deepEqual(first.map(g=>g.bylNaWalce),[true,false]);
 const next=dolaczAktywnosc(first,evidence,189);
 assert.deepEqual(next.map(g=>g.bylNaWalce),[true,true]);
 assert.deepEqual(dolaczAktywnosc(next,[],189).map(g=>g.bylNaWalce),[null,null]);
 assert.deepEqual(next.map(g=>przygotujGraczaDoZapisu(g,false).bylNaWalce),[null,null]);
 assert.deepEqual(first.map(g=>g.bylNaWalce),[true,false]);
});
test("Conflicting OCR times and invalid readings do not become automatic absences",()=>{
 const rank=["A","B","C"].map(nazwa=>({nazwa,obrazenia:1,tarcze:0}));
 const evidence=scalAktywnosc([{nazwa:"A",minutTemu:20},{nazwa:"A",minutTemu:21},{nazwa:"B",minutTemu:-1},{nazwa:"C",minutTemu:"?"}]);
 assert.deepEqual(dolaczAktywnosc(rank,evidence,0).map(g=>g.bylNaWalce),[null,null,null]);
});

test("FORMER MEMBERS: history proves two players, a remembered correction joining them is ignored",async()=>{
  const {rozniGracze,bezpieczneAliasy,nickBylego,bylyCzlonekOk,kontrolaWalki:check}=await import("../src/walkiQuality.js");
  const roster=[{id:1,nazwa:"™FAM™B4stek"},{id:2,nazwa:"Kasia"}];
  const row=(nazwa,obrazenia,extra={})=>({nazwa,obrazenia,tarcze:0,poziom:100,...extra});
  const walki=[{data:"2026-12-01",gracze:[row("™FAM™B4stek",300),row("™FAM™Sonny",200)]}];
  const aliases={sonny:{id:"1",nazwa:"™FAM™B4stek"},b4stck:{id:"1",nazwa:"™FAM™B4stek"}};
  assert.equal(dopasujNick("Sonny",roster,aliases),"™FAM™B4stek","reproduces the reported wrong correction");
  assert.equal(rozniGracze(walki,"Sonny","B4stek"),true);
  const safe=bezpieczneAliasy(aliases,walki);
  assert.deepEqual(Object.keys(safe),["b4stck"],"an ordinary OCR correction stays");
  assert.equal(dopasujNick("Sonny",roster,safe),"Sonny");
  // Same numbers can be one old reading saved twice; activity-only or missing data prove nothing.
  assert.equal(rozniGracze([{gracze:[row("B4stek",300),row("Sonny",300)]}],"Sonny","B4stek"),false);
  assert.equal(rozniGracze([{gracze:[row("B4stek",300),row("Sonny",0,{tylkoAktywnosc:true})]}],"Sonny","B4stek"),false);
  assert.equal(rozniGracze([{gracze:[row("B4stek",300)]},{gracze:[row("Sonny",200)]}],"Sonny","B4stek"),false);
  assert.equal(rozniGracze([{gracze:[row("B4stek",300),row("Sonny",null)]}],"Sonny","B4stek"),false);
  assert.deepEqual(bezpieczneAliasy(aliases,[]),aliases);
  // The former member keeps the exact nick from history, never a current member's one.
  assert.equal(nickBylego("SONNY",roster,walki),"™FAM™Sonny");
  assert.equal(nickBylego("Nowy",roster,walki),null);
  assert.equal(nickBylego("B4stek",roster,walki),null);
  const former=row("™FAM™Sonny",50,{bylyCzlonek:true});
  assert.equal(bylyCzlonekOk(former,roster),true);
  for(const bad of [row("™FAM™Sonny",50),{...former,bylyCzlonek:"true"},{...former,nazwa:"B4stek"},{...former,nazwa:"★★"},{...former,nazwa:" Sonny"},{...former,nazwa:null}])assert.equal(bylyCzlonekOk(bad,roster),false);
  const current=row("™FAM™B4stek",300);
  assert.deepEqual(check([current,former],roster).obcy,[]);
  assert.deepEqual(check([current,row("™FAM™Sonny",50)],roster).obcy,["™FAM™Sonny"]);
  assert.deepEqual(check([current,former,former],roster).duplikaty,["™FAM™Sonny"]);
  assert.deepEqual(check([current,former],[...roster,{id:3,nazwa:"Sonny"}]).obcy,["™FAM™Sonny"],"back in the roster means choosing the member");
});
