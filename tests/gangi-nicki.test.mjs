import test from "node:test";
import assert from "node:assert/strict";
import {kluczNicku,tagZdjecia,zdjeciaZNickami,nickiZOdczytu,ktoToJest,polaczGraczy,rozlaczGracza,reczniePolaczeni,oddzielGracza,poprawNick} from "../src/gangiNicki.mjs";
import * as L from "../src/gangiClassicLogika.js";
// All gangs and nicks here are invented; the reading faults copy the reported kinds.
const shot=(data,rows)=>({data,ts:Date.parse(data+"T12:00:00Z"),moc:rows.reduce((s,r)=>s+r[1],0),liczba:rows.length,gracze:rows.map(([n,l,x],i)=>({m:i+1,n,l,...x}))});
const names=(nazwa,...n)=>zdjeciaZNickami({nazwa,snapshoty:[shot("2026-12-04",n.map((x,i)=>[x,3000-i]))]})[0].gracze.map(g=>g.n);
// Who is the same person in the first and the last photo.
const compare=(nazwa,...photos)=>{const s=zdjeciaZNickami({nazwa,snapshoty:photos}),a=new Map(s[0].gracze.map(g=>[g.n,g.l])),b=s[s.length-1].gracze,now=new Set(b.map(g=>g.n));
 return {new:b.filter(g=>!a.has(g.n)).map(g=>g.n).sort(),gone:[...a.keys()].filter(n=>!now.has(n)).sort(),gain:Object.fromEntries(b.filter(g=>a.has(g.n)).map(g=>[g.n,g.l-a.get(g.n)]))};};

test("Nicks lose the gang tag, ornaments, roles and avatar frame captions",()=>{
 assert.deepEqual(names("✨✨XYLO✨✨","✨XY✨ Kamilo","✨ XY ✨ Dominooo ✨CPT","✨XY⬜Majstrox","✨XY✨√BINGOO™","ZoRro","✨xy✨ j ó z e k","✨XY✨ C☆E☆Z☆A☆R","✨XY✨ ♡JAGÓDKA♡","✨XY✨ DANKO_MEL✨"),
  ["Kamilo","Dominooo","Majstrox","BINGOO","ZoRro","józek","CEZAR","JAGÓDKA","DANKO_MEL"]);
 assert.deepEqual(names("Ogniwo","⛓️OgB⛓️Ewa⛓️BOSS","OgB⛓Zenon","⛓️OgB⛓️Ⓜ️ⒶⓇⒺⓀ⛓️","HACIENDA Romek","⛓️OgB⛓️3Pak⛓️"),["Ewa","Zenon","MAREK","Romek","3Pak"]);
 assert.deepEqual(names("Blood☆Kruki","B☆K•Marcel","B☆K•ØLGA","B☆KBalon","B☆K❤️Ⓐⓢⓘⓐ❤️"),["Marcel","OLGA","Balon","Asia"]);
});
test("Decorative x around the tag and literal TM letters are not part of a nick",()=>{
 assert.deepEqual(names("𝓍77🤍QUASI𝓍","ე77Kovaɔ","χ77Tomaszχ","x77Zofiax","χHEJ❶TU❸BYŁEMχ"),["Kova","Tomasz","Zofia","HEJ1TU3BYŁEM"]);
 assert.deepEqual(names("Rodzina","™ROD™Tata","™ROD™Ola","™ROD™Iwo","ROD TMCzupak","TMⓡⓞⓓTMb5tek"),["Tata","Ola","Iwo","Czupak","b5tek"]);
 assert.deepEqual(names("XD","™XD™Ala","™XD™Ola","™XD™Iwo"),["Ala","Ola","Iwo"]);
});
test("Real letters survive: Polish names, whole foreign alphabets, and nicks that only look like a tag",()=>{
 assert.deepEqual(names("SpaⓇki","SpaⓇŁukasz","SpaⓇΝίκος","SpaⓅMia","SpaⓅki Świstak"),["Łukasz","Νίκος","Mia","Świstak"]);
 assert.deepEqual(names("OPAL","✨OP✨Ala","✨OP✨Ela","✨OP✨Iga","Opel","Topek"),["Ala","Ela","Iga","Opel","Topek"]);
 assert.equal(tagZdjecia(["Marek","Marta","Ola","Zenek","Iwo","Bolo"]),"");assert.equal(tagZdjecia([]),"");
 assert.deepEqual(names("X","彡","Ala"),["彡","Ala"]);
});
test("Different readings of one fancy nick are one player; truly new and departed players stay so",()=>{
 const r=compare("✨✨XYLO✨✨",
  shot("2026-12-06",[["✨XY✨ Filar",5000],["✨✨XY✨✨ MAЯCłNEK✨✨",3889],["✨✨XY✨✨ PłOŖUN✨✨",3852],["✨XY✨ⓋⒺⓇⓄ",3563],["✨ XY ✨ Gαbισ92 ✨",2920]]),
  shot("2027-01-01",[["✨XY✨ Filar",5500],["✨XY✨ PłØRUN ✨",4366],["✨XY✨ Mªя¢ıиεк ✨",4286],["✨XY✨ Lutek ✨✨",3459],["✨XY✨ Gablos92✨",3258]]));
 assert.deepEqual(r.new,["Lutek"]);assert.deepEqual(r.gone,["VERO"]);assert.deepEqual(Object.values(r.gain).sort((a,b)=>a-b),[338,397,500,514]);
});
test("Following photo by photo joins what the first and last reading alone could not",()=>{
 const a=shot("2026-12-01",[["Filar",5000],["KRUSZYNA",3000]]),b=shot("2026-12-04",[["Filar",5040],["KRUSZVNA",3060]]),c=shot("2026-12-07",[["Filar",5080],["KRU5ZVMA",3110]]),d=shot("2026-12-10",[["Filar",5120],["XRU5ZVMA",3150]]);
 assert.deepEqual(compare("G",a,d).new,["XRU5ZVMA"]);
 const r=compare("G",a,b,c,d);assert.deepEqual(r.new,[]);assert.deepEqual(r.gone,[]);assert.equal(Object.values(r.gain).includes(150),true);
});
test("Level and number rules: a drop, an impossible jump and a second account are never merged; short nicks need an exact match",()=>{
 const one=(x,y,d="2026-12-04")=>compare("G",shot("2026-12-01",[["Filar",5000],x]),shot(d,[["Filar",5040],y]));
 assert.deepEqual(one(["Krystian",3000],["Krystlan",2900]).new,["Krystlan"]);assert.deepEqual(one(["Krystian",3000],["Krystian",5000]).new,["Krystian (2)"]);
 assert.equal(zdjeciaZNickami({nazwa:"G",snapshoty:[shot("2026-12-01",[["Krystian",3000]]),shot("2026-12-04",[["Krystian",5000]])]})[1].gracze[0].n,"Krystian (2)");
 assert.deepEqual(one(["Ola",3000],["Ala",3020]).gain,{Filar:40});
 assert.deepEqual(one(["Krystian",3000],["Krystlan",3040]).gain,{Filar:40,Krystian:40});
});
test("Two equally similar players are not guessed",()=>{
 const r=compare("G",shot("2026-12-01",[["Filar",5000],["Marianka",3000],["Marlanko",2990]]),shot("2026-12-04",[["Filar",5040],["Marlanke",3030]]));
 assert.equal(r.new.length,1);assert.equal(r.gone.length,2);
});
test("A returning player is recognised after a break, and the Mob placeholder is not a player",()=>{
 const s=zdjeciaZNickami({nazwa:"G",snapshoty:[shot("2026-12-01",[["Filar",5000],["Zenek",2000]]),shot("2026-12-10",[["Filar",5100],["Mob",6]]),shot("2026-12-20",[["Filar",5200],["Zenek",2300]])]});
 assert.deepEqual(s.map(x=>x.gracze.length),[2,1,2]);assert.equal(s[2].gracze[1].n,"Zenek");
});
test("One spelling: plain reading beats fancy ones in old photos too, a hand-typed nick wins, stored data is untouched",()=>{
 const g={nazwa:"✨✨XYLO✨✨",snapshoty:[shot("2026-12-01",[["✨XY✨ PłOŖUN",3000],["✨XY✨ Ala",2000],["✨XY✨ Ela",1900]]),shot("2026-12-04",[["PIORUN",3040],["Ala",2010],["Ela",1910]])]},before=JSON.stringify(g);
 assert.deepEqual(zdjeciaZNickami(g).map(s=>s.gracze[0].n),["PIORUN","PIORUN"]);assert.equal(zdjeciaZNickami(g)[0].gracze[0].surowy,"✨XY✨ PłOŖUN");
 const h={...g,snapshoty:[g.snapshoty[0],shot("2026-12-04",[["Piorun",3040,{reczny:true}],["Ala",2010],["Ela",1910]]),shot("2026-12-07",[["PIORUN",3080],["Ala",2020],["Ela",1920]])]};
 assert.ok(zdjeciaZNickami(h).every(s=>s.gracze[0].n==="Piorun"));assert.equal(JSON.stringify(g),before);
});
test("A new reading gives clean nicks from AI, or from the full name when AI omits them",()=>{
 const rows=L.scalOdczyty([{gang:{nazwa:"✨✨XYLO✨✨",moc:9000,czlonkow:3},gracze:[{miejsce:1,nazwa:"✨XY✨ ₳Đ₳₥ ✨",nick:"ADAM",poziom:4000},{miejsce:2,nazwa:"✨XY✨ Ala",poziom:3000},{miejsce:3,nazwa:"✨XY✨ Ela✨CPT",nick:"XY Ela",poziom:2000},{miejsce:4,nazwa:"Mob",nick:"Mob",poziom:6}]}]).gracze;
 const out=nickiZOdczytu(null,"✨✨XYLO✨✨",rows);
 assert.deepEqual(out,[{m:1,n:"ADAM",l:4000},{m:2,n:"Ala",l:3000},{m:3,n:"Ela",l:2000}]);
});
const base={nazwa:"𝓍77🤍QUASI𝓍",snapshoty:[shot("2026-12-04",[["x77Filarx",5000],["x77Hejkax",3608],["x77Zofiax",3200],["x77Dawnyx",2965]])]};
const fresh=[{m:1,n:"Filar",l:5400},{m:2,n:"Hej1tu3bylem",l:4096},{m:3,n:"ZOFIA",l:3700},{m:4,n:"Obcy",l:3600}];
test("Kto to? recognises the sure ones, proposes the likely one and lists who is missing",()=>{
 const k=ktoToJest(base,"2027-01-01",fresh);
 assert.deepEqual(k.wiersze.map(w=>w.nazwa),["Filar",null,"Zofia",null]);assert.equal(k.wiersze[1].propozycja.nazwa,"Hejka");assert.equal(k.wiersze[3].propozycja,null);
 assert.deepEqual(k.brakujacy.map(b=>b.nazwa),["Hejka","Dawny"]);
 const yes=ktoToJest(base,"2027-01-01",fresh.map((g,i)=>i===1?{...g,ten:k.wiersze[1].propozycja.surowy}:g));assert.equal(yes.wiersze[1].nazwa,"Hejka");assert.equal(yes.wiersze[1].jak,"reczny");
 const no=ktoToJest(base,"2027-01-01",fresh.map((g,i)=>i===2?{...g,nowy:true}:g));assert.equal(no.wiersze[2].nazwa,null);assert.ok(no.brakujacy.some(b=>b.nazwa==="Zofia"));
 assert.deepEqual(ktoToJest(base,"2026-12-01",fresh).wiersze,[null,null,null,null]);assert.deepEqual(ktoToJest(null,"2026-12-01",fresh).brakujacy,[]);
});
test("A person marked as new by a human is never merged again, also later; an unconfirmed likeness is only uncertain",()=>{
 const g=mark=>({nazwa:"G",snapshoty:[shot("2026-12-01",[["Filar",5000],["Krystian",3000]]),shot("2026-12-04",[["Filar",5040],["Krystlan",3040,mark]]),shot("2026-12-07",[["Filar",5080],["Krystlan",3080]])]});
 const cmp=x=>{const s=zdjeciaZNickami(x);return L.porownaj(s[0],s[2]);};
 assert.equal(cmp(g({})).zmiany.find(z=>z.delta===80&&z.nick!=="Filar")?.pewne,true);
 const r=cmp(g({nowy:true}));assert.deepEqual(r.nowi.map(x=>x.n),["Krystlan"]);assert.deepEqual(r.odeszli.map(x=>x.n),["Krystian"]);assert.equal(r.konta.length,0);
 const s=zdjeciaZNickami({nazwa:"G",snapshoty:[shot("2026-12-01",[["Filar",5000],["Marianka",3000],["Marlanko",2990]]),shot("2026-12-04",[["Filar",5040],["Marlanke",3030]])]});
 assert.ok(L.porownaj(s[0],s[1]).zmiany.filter(z=>z.nick!=="Filar").every(z=>!z.pewne));
});
test("Joining by hand in history adds one marker, survives later photos and can be undone",()=>{
 const g={...base,snapshoty:[...base.snapshoty,{...shot("2027-01-01",[]),gracze:fresh},shot("2027-01-03",[["Filar",5420],["Hej1tu3bylem",4110]])]};
 const j=polaczGraczy(g,"Hej1tu3bylem","Hejka"),s=zdjeciaZNickami(j);
 assert.equal(s[0].gracze[1].n,s[2].gracze[1].n);assert.equal(L.porownaj(s[0],s[2]).zmiany.find(z=>z.delta===502)?.pewne,true);
 assert.deepEqual(j.snapshoty[1].gracze[1],{m:2,n:"Hej1tu3bylem",l:4096,ten:"x77Hejkax"});assert.equal(j.snapshoty[0],g.snapshoty[0]);
 const [p]=reczniePolaczeni(j);assert.deepEqual(rozlaczGracza(j,p.data,p.surowy,p.m),g);
 assert.equal(polaczGraczy(g,"Filar","Hejka"),null);assert.equal(polaczGraczy(g,"Zofia","Filar"),null);assert.equal(polaczGraczy(g,"Nikt","Hejka"),null);
});
test("Recognition is stable: repeated reading gives equal results and survives odd data",()=>{
 assert.deepEqual(zdjeciaZNickami(base),zdjeciaZNickami({...base}));assert.deepEqual(zdjeciaZNickami(null),[]);assert.deepEqual(zdjeciaZNickami({snapshoty:[{data:"2026-12-01"}]})[0].gracze,[]);
 assert.equal(names("G","","™","🔥").length,3);assert.equal(kluczNicku(undefined),"");
});

test("A player misread on one photo in the middle is the same player, only when exactly one person fits",()=>{
 const s=(d,x,l)=>shot(d,[["Filar",l+2000],[x,l]]),g={nazwa:"G",snapshoty:[s("2026-12-01","Brzoza",3000),s("2026-12-10","QQ#W!",3100),s("2026-12-20","Brzoza",3200)]};
 const z=zdjeciaZNickami(g);assert.deepEqual(z.map(x=>x.gracze[1].n),["Brzoza","Brzoza","Brzoza"]);assert.equal(z[1].gracze[1].surowy,"QQ#W!");
 assert.equal(L.wzrostOrganiczny(g,null).delta,400);
 const two={nazwa:"G",snapshoty:[shot("2026-12-01",[["Brzoza",3000],["Modrzew",2990]]),shot("2026-12-10",[["QQW",3100],["ZZV",3090]]),shot("2026-12-20",[["Brzoza",3200],["Modrzew",3190]])]};
 assert.deepEqual(zdjeciaZNickami(two)[1].gracze.map(x=>x.n),["QQW","ZZV"]);
 const human={...g,snapshoty:g.snapshoty.map((x,i)=>i===1?{...x,gracze:x.gracze.map(y=>y.n==="QQ#W!"?{...y,nowy:true}:y)}:x)};
 assert.notEqual(zdjeciaZNickami(human)[1].gracze[1].n,"Brzoza");
 assert.equal(compare("G",shot("2026-12-01",[["Filar",5000],["Brzoza",3000]]),shot("2026-12-10",[["Filar",5050]]),shot("2026-12-20",[["Filar",5090],["Brzosa",3200]])).gain.Brzoza,200);
});
test("AI spelling gives way to Polish letters and to a crossed T read as F",()=>{
 const rows=[["✨XY✨ Świerszcz","Swierszcz"],["✨XY✨ ₳₦łfØN","ANLFON"],["✨XY✨ Ola","Ola"],["✨XY✨ Felek","Felek"]].map(([pelny,n],i)=>({m:i+1,pelny,n,l:3000-i}));
 assert.deepEqual(nickiZOdczytu(null,"✨✨XYLO✨✨",rows).map(x=>x.n),["Świerszcz","ANITON","Ola","Felek"]);
 const g={nazwa:"G",snapshoty:[shot("2026-12-01",[["✨Świerszcz✨",3000]]),shot("2026-12-04",[["Swierszcz",3010]])]};
 assert.deepEqual(zdjeciaZNickami(g).map(s=>s.gracze[0].n),["Świerszcz","Świerszcz"]);
});
test("A corrected nick holds in every photo and for later readings, keeps the raw reading and can be removed",()=>{
 const g={nazwa:"G",snapshoty:[shot("2026-12-01",[["KRVSZVNA",3000],["Ala",2000]]),shot("2026-12-04",[["KRVSZYNA",3010],["Ala",2010]])]};
 const p=poprawNick(g,zdjeciaZNickami(g)[0].gracze[0].n," Kruszyna ");
 assert.deepEqual(zdjeciaZNickami(p).map(s=>s.gracze[0].n),["Kruszyna","Kruszyna"]);assert.equal(p.snapshoty[1].gracze[0].n,"KRVSZYNA");assert.deepEqual(p.snapshoty[0],g.snapshoty[0]);
 const later={...p,snapshoty:[...p.snapshoty,shot("2026-12-07",[["KRVSZVNA",3020],["Ala",2020]])]};assert.ok(zdjeciaZNickami(later).every(s=>s.gracze[0].n==="Kruszyna"));
 assert.equal(ktoToJest(later,"2026-12-10",[{m:1,n:"Kruszyna",l:3030}]).wiersze[0].jak,"nick");
 const again=poprawNick(later,"Kruszyna","Kruszynka");assert.equal(again.snapshoty.flatMap(s=>s.gracze).filter(x=>x.nick).length,1);assert.equal(zdjeciaZNickami(again)[0].gracze[0].n,"Kruszynka");
 assert.deepEqual(poprawNick(p,"Kruszyna",""),g);assert.equal(poprawNick(g,"Nikt","X"),null);
});
test("Someone else: the answer separates two similar players and can be undone",()=>{
 const g={nazwa:"G",snapshoty:[shot("2026-12-01",[["Filar",5000],["Marianna",3000]]),shot("2026-12-04",[["Filar",5040],["Marcelka",3040]])]};
 const z=zdjeciaZNickami(g),q=L.porownaj(z[0],z[1]).zmiany.find(x=>x.nick!=="Filar");
 assert.equal(q.pewne,false);assert.equal(L.porownaj(...zdjeciaZNickami(polaczGraczy(g,"Marcelka","Marianna"))).zmiany.every(x=>x.pewne),true);
 const o=oddzielGracza(g,z[1].gracze[1].n),y=zdjeciaZNickami(o),r=L.porownaj(y[0],y[1]);
 assert.deepEqual(r.nowi.map(x=>x.n),["Marcelka"]);assert.deepEqual(r.odeszli.map(x=>x.n),["Marianna"]);
 const [p]=reczniePolaczeni(o);assert.equal(p.inny,true);assert.deepEqual(rozlaczGracza(o,p.data,p.surowy,p.m),g);
});
