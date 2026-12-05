import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const src=await readFile(new URL("../src/gangiLogika.js",import.meta.url),"utf8");
const L=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
const sn=ls=>({gracze:ls.map(l=>({l})),moc:999999});
test("GANGI median and mean use actual levels, even and odd counts, no input mutation",()=>{
 const a=sn([90,10,20,30]);assert.deepEqual(L.statystykiPoziomow(a),{liczba:4,srednia:37.5,mediana:25});assert.equal(a.gracze[0].l,90);
 assert.deepEqual(L.statystykiPoziomow(sn([100,1,2])),{liczba:3,srednia:103/3,mediana:2});
 assert.deepEqual(L.statystykiPoziomow(sn([1,null,"3",NaN,-1])),{liczba:1,srednia:1,mediana:1});
 assert.deepEqual(L.statystykiPoziomow(undefined),{liczba:0,srednia:null,mediana:null});
});
test("GANGI ranking prioritizes chosen metric, missing data last, stable ties",()=>{
 const a={g:{id:"a"},moc:100,w:{pctNaTydzien:5,delta:15},poziomy:{mediana:30,srednia:35}},b={g:{id:"b"},moc:200,w:{pctNaTydzien:2,delta:40},poziomy:{mediana:50,srednia:60}},c={g:{id:"c"},moc:300,w:null,poziomy:{mediana:null,srednia:null}};
 const rows=[c,b,a], ids=mode=>L.sortujStatystykiGangow(rows,mode).map(w=>w.g.id);
 assert.deepEqual(ids("tempo"),["a","b","c"]);assert.deepEqual(ids("moc"),["c","b","a"]);assert.deepEqual(ids("mediana"),["b","a","c"]);assert.deepEqual(ids("srednia"),["b","a","c"]);assert.deepEqual(ids("przyrost"),["b","a","c"]);assert.deepEqual(rows,[c,b,a]);
});

const day=86400000;
const snap=(i,rows)=>({ts:1795564800000+i*day,gracze:rows.map(([n,l],j)=>({n,l,m:j+1})),moc:rows.reduce((s,r)=>s+r[1],0)});
const gang=rows=>({snapshoty:rows.map((r,i)=>snap(i,r))});
test("GANGI identity strips only separated CPT/BOSS suffix, preserves actual nick and gang name",()=>{
 assert.equal(L.normGracza("⚡GR⚡ Suker ⚡ CPT"),L.normGracza("⚡GR⚡ Suker ⚡"));
 assert.equal(L.normGracza("Madzia BOSS"),"madzia");
 assert.equal(L.normGracza("Boss"),"boss");assert.equal(L.normGracza("BigBoss"),"bigboss");assert.equal(L.normGracza("CPT Adam"),"cptadam");
 assert.equal(L.normNazwa("Madzia BOSS"),"madziaboss");
 const g=gang([[["Suker CPT",2888],["Madzia CPT",2655]],[["Suker",3312],["Madzia BOSS",3134]]]);
 const r=L.sledzGraczy(g);assert.equal(r.nowi.length,0);assert.equal(r.odeszli.length,0);assert.equal(L.wzrostOrganiczny(g).delta,903);
 assert.deepEqual(r.wiersze.map(x=>x.nick),["Suker","Madzia BOSS"]);
});
test("GANGI joins, leaves and returns count only documented continuous growth; all views agree",()=>{
 const g=gang([[["A",100],["Leaver",300]],[["A",120],["Leaver",330],["New",1500]],[["A",140],["New",1600]],[["A",160],["New",1700],["Leaver",500]],[["A",180],["New",1900],["Leaver",530]]]);
 const r=L.sledzGraczy(g),w=L.wzrostOrganiczny(g),map=L.przyrostyGraczy(g).mapaPoMiejscu;
 assert.equal(r.wiersze.find(x=>x.nick==="New").delta,400);
 assert.equal(r.wiersze.find(x=>x.nick==="Leaver").delta,60);
 assert.equal(r.wiersze.find(x=>x.nick==="Leaver").powroty,1);
 assert.equal(w.delta,540);assert.equal(r.wiersze.reduce((s,x)=>s+x.delta,0),w.delta);
 assert.equal(map[2].delta,400);assert.equal(map[2].nowy,true);assert.equal(map[3].delta,60);
 assert.equal(L.serieOrganiczna(g).at(-1).wartosc,w.pct);
 const departed=L.sledzGraczy({snapshoty:g.snapshoty.slice(0,3)}).wiersze.find(x=>x.nick==="Leaver");assert.equal(departed.aktywny,false);assert.equal(departed.delta,30);
 const cut=L.sledzGraczy(g,g.snapshoty[2].ts);assert.equal(cut.wiersze.find(x=>x.nick==="New").delta,300);
});
test("GANGI unresolved OCR and duplicate normalized names do not add fictional growth",()=>{
 const g=gang([[["Sukee",100],["Adam CPT",200],["Adam",300]],[["Suker BOSS",200],["Adam",400],["Adam BOSS",500]],[["Suker",230],["Adam",600]]]);
 const r=L.sledzGraczy(g);
 assert.ok(r.niepewne.some(x=>x.typ==="nick"));assert.ok(r.niepewne.some(x=>x.typ==="kolizja"));
 assert.equal(L.wzrostOrganiczny(g).delta,30);assert.equal(r.wiersze.reduce((s,x)=>s+x.delta,0),30);
});
test("GANGI falling OCR level and recovery do not double count; one snapshot has no growth",()=>{
 const g=gang([[["Tester",100]],[["Tester",120]],[["Tester",90]],[["Tester",120]],[["Tester",130]]]);
 assert.equal(L.wzrostOrganiczny(g).delta,30);assert.equal(L.sledzGraczy(g).wiersze[0].pewne,false);
 assert.equal(L.wzrostOrganiczny({snapshoty:g.snapshoty.slice(0,1)}),null);
 assert.equal(L.przyrostyGraczy(g,g.snapshoty.at(-1).ts),null);
});

test("GANGI actual power includes transfers; organic growth and current roster remain distinct",()=>{
 const g=gang([[["A",100],["Former",300]],[["A",120],["Former",330]],[["A",150]]]);
 assert.equal(L.wzrostOrganiczny(g).delta,80);
 assert.equal(L.zmianaRzeczywista(g).delta,-250);
 assert.equal(L.zmianaRzeczywista(g).pct,-62.5);
 const active=L.sledzGraczy(g).wiersze.filter(x=>x.aktywny);
 assert.equal(active.length,1);assert.equal(active[0].delta,50);
 assert.equal(L.statystykiPoziomow(g.snapshoty.at(-1)).mediana,150);
 assert.equal(L.zmianaRzeczywista(g,g.snapshoty.at(-1).ts),null);
 const bad={snapshoty:[{...snap(0,[["A",100]]),moc:null,liczba:2},snap(1,[["A",120]])]};
 assert.equal(L.zmianaRzeczywista(bad),null);
});
test("GANGI gap uses only common measured dates, handles crossing, one or no common dates",()=>{
 const f={snapshoty:[snap(0,[["A",100]]),snap(1,[["A",140]]),snap(2,[["A",220]]),snap(4,[["A",400]])]};
 const r={snapshoty:[snap(0,[["B",180]]),snap(2,[["B",200]]),snap(3,[["B",500]])]};
 const d=L.dystansDoRywala(f,r);
 assert.equal(d.poczatkowy,80);assert.equal(d.aktualny,-20);assert.equal(d.poprawa,100);assert.equal(d.liczba,2);
 assert.equal(d.do,new Date(f.snapshoty[2].ts).toISOString().slice(0,10));
 const inverse=L.dystansDoRywala(r,f);assert.equal(inverse.poprawa,-100);
 assert.equal(L.dystansDoRywala(f,r,f.snapshoty[1].ts).poprawa,null);
 assert.equal(L.dystansDoRywala(f,r,f.snapshoty[3].ts),null);
 assert.equal(L.dystansDoRywala(f,{snapshoty:[snap(1,[["B",160]])]}).poprawa,null);
});
test("GANGI sort by net change in power independent from organic growth",()=>{
 const a={g:{id:"a"},w:{pctNaTydzien:7},net:{delta:-500}},b={g:{id:"b"},w:{pctNaTydzien:2},net:{delta:600}},c={g:{id:"c"},w:null,net:null};
 assert.deepEqual(L.sortujStatystykiGangow([c,b,a],"zmianaMocy").map(x=>x.g.id),["b","a","c"]);
 assert.deepEqual(L.sortujStatystykiGangow([c,b,a],"tempo").map(x=>x.g.id),["a","b","c"]);
});

test("SMART MATCHING role and enclosed letter normalization preserves display name",()=>{
 assert.equal(L.normGracza("GR 🅹🆄🅽🅸🅾🆁 CPT"),"grjunior");
 assert.equal(L.normGracza("GR ⒿⓊⓃⒾⓄⓇ"),"grjunior");
 assert.equal(L.normNazwa("GR 🅹🆄🅽🅸🅾🆁"),"gr");
});
test("SMART MATCHING confirmed variants restore recurring OCR gain across full season; undo and different",()=>{
 const g=gang([[["GR MAJSTER",100]],[["GR MA⚡STER",120]],[["GR MAJSTER",140]],[["GR MA▪STER",160]],[["GR MAJSTER",180]]]);
 assert.equal(L.wzrostOrganiczny(g).delta,0);
 const d=L.zmienDecyzjeNickow(g,"GR MAJSTER","GR MA⚡STER","same"),fixed={...g,decyzjeNickow:d};
 assert.equal(L.wzrostOrganiczny(fixed).delta,80);assert.equal(L.sledzGraczy(fixed).nowi.length,0);
 assert.equal(L.przyrostyGraczy(fixed).mapaPoMiejscu[1].delta,80);
 assert.equal(L.wzrostOrganiczny(fixed,g.snapshoty[2].ts).delta,40);
 assert.equal(L.serieOrganiczna(fixed).at(-1).wartosc,L.wzrostOrganiczny(fixed).pct);
 assert.equal(L.historiaWariantu(g,"GR MA⚡STER").length,2);
 const undo=L.zmienDecyzjeNickow(fixed,"GR MAJSTER","GR MA⚡STER","undo");assert.deepEqual(undo,[]);
 const diff={...g,decyzjeNickow:L.zmienDecyzjeNickow(g,"GR MAJSTER","GR MA⚡STER","different")};
 assert.equal(L.sledzGraczy(diff).niepewne.length,0);assert.equal(L.wzrostOrganiczny(diff).delta,0);
 assert.equal(L.zmianyDoWeryfikacji(g).length,4);
 assert.equal(g.decyzjeNickow,undefined);
});
test("SMART MATCHING conflicts and transitive negative decisions cannot invent growth",()=>{
 const g=gang([[["Alpha",100]],[["Alphx",120]],[["Alphy",140]],[["Alpha",160]]]);
 const one={...g,decyzjeNickow:L.zmienDecyzjeNickow(g,"Alpha","Alphx","same")};
 const two={...one,decyzjeNickow:L.zmienDecyzjeNickow(one,"Alphx","Alphy","same")};
 assert.equal(L.wzrostOrganiczny(two).delta,60);
 assert.throws(()=>L.zmienDecyzjeNickow(two,"Alpha","Alphy","different"),/Konflikt/);
 const collision={...two,snapshoty:[...g.snapshoty,snap(4,[["Alpha",180],["Alphx",170]])]};
 assert.equal(L.planDopasowan(collision).blokady.length,2);
 assert.equal(L.wzrostOrganiczny(collision).delta,20);
 assert.throws(()=>L.zmienDecyzjeNickow({...g,snapshoty:collision.snapshoty},"Alpha","Alphx","same"),/Konflikt/);
 assert.throws(()=>L.zmienDecyzjeNickow(g,"Alpha","Unknown","same"),/Brak/);
});

// Screenshot-derived approximation: decorative glyphs can differ from raw stored OCR.
// Decisions must still be confirmed by an administrator.
const opOld=[["✨OP✨ ■wa®iaт■ ✨",4385],["✨OP✨ MAЯCINTΛK ✨CPT✨",3861],["✨OP✨ Paβlo92✨",2904],["Stable",57012]];
const opNew=[["✨ OP ✨ □wa®iaf□ ✨",4393],["✨ OP ✨ MMaяCINIAK ✨",3886],["✨OP✨ Pab|o92✨",2920],["Stable",57625]];
test("SMART MATCHING V2 proposes three screenshot-style variants without adding unconfirmed growth",()=>{
 const g=gang([opOld,opNew]),r=L.sledzGraczy(g);
 assert.equal(r.niepewne.filter(x=>x.typ==="nick").length,3);assert.equal(r.nowi.length,3);assert.equal(r.odeszli.length,3);
 assert.equal(L.wzrostOrganiczny(g).delta,613);
 let fixed=g;
 for(const x of r.niepewne)fixed={...fixed,decyzjeNickow:L.zmienDecyzjeNickow(fixed,x.a[0],x.b[0],"same")};
 assert.equal(L.wzrostOrganiczny(fixed).delta,662);assert.equal(L.sledzGraczy(fixed).nowi.length,0);assert.equal(L.sledzGraczy(fixed).odeszli.length,0);
 assert.equal(L.zmianaRzeczywista(fixed).delta,662);assert.equal(g.decyzjeNickow,undefined);
 const undo={...fixed,decyzjeNickow:L.zmienDecyzjeNickow(fixed,opOld[0][0],opNew[0][0],"undo")};
 assert.equal(L.wzrostOrganiczny(undo).delta,654);
});
test("SMART MATCHING V2 keeps persisted keys unchanged and uses confusables only as suggestions",()=>{
 const g=gang([[["Paβlo92",2904]],[["Pab|o92",2920]]]);
 assert.notEqual(L.normGracza("Paβlo92"),L.normGracza("Pab|o92"));
 assert.equal(L.wzrostOrganiczny(g).delta,0);assert.equal(L.sledzGraczy(g).niepewne.length,1);
 const d=L.zmienDecyzjeNickow(g,"Paβlo92","Pab|o92","different");
 assert.equal(L.sledzGraczy({...g,decyzjeNickow:d}).niepewne.length,0);
});
test("SMART MATCHING V2 rejects ambiguous alternatives, historical co-occurrence and unrelated close levels",()=>{
 const amb=gang([[["Alpha77",1000]],[["Alpha78",1010],["Alpha79",1010]]]);
 assert.equal(L.sledzGraczy(amb).niepewne.length,0);
 const together=gang([[["Alpha77",1000],["Alpha78",990]],[["Alpha77",1010]],[["Alpha78",1020]]]);
 assert.equal(L.sledzGraczy(together).niepewne.length,0);
 assert.equal(L.sledzGraczy(gang([[["CompletelyDifferent",1000]],[["OtherPlayer",1001]]])).niepewne.length,0);
});
