import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../src/liga.mjs";
import * as Z from "../src/ligaZwiad.mjs";
import {gangusRadzi} from "../src/gangus.mjs";
// Synthetic gangs and players; only the layout and number formats follow the game.
const DZIS="2026-12-30",NAZWY=["Orły","Family ❤️❤️","Wilki Północy","Kruki","Żmije","Sępy"];
const ranking={typ:"ranking",sezon:57,nazwaSezonu:"Test",dywizja:1,gangi:NAZWY.map((nazwa,i)=>({pozycja:i+1,nazwa,korony:10-i,punkty:150-i*5,nasz:i===1}))};
const WILKI=[["★Alfa2★",1131,"29,36M"],["WP™Bravo",2457,"8,85M"],["WP™Cezar",2257,"3,07M"],["Delta",2738,"1,93M"],["Echo",1380,"1,37M"],["ⱤØBERT",1484,"908,68k"],["Gamma",2094,"761,53k"],["Hektor",1535,"625,6k"],["Iwan",1476,"588,18k"],["Młody",1453,"34,28k"],["Kordian",1883,"31,57k"],["Lew♥",1956,"14,33k"],["Mars☠️®",1476,"10,98k"],["Neon",1413,"10,48k"],["Oskar",1156,"8 727"],["ᴘɪʀᴀᴛ",3164,"7 467"],["Rysiek",2511,"2 482"],["☆彡Sokół彡☆",2019,"2 015"],["Tytan",1559,"1 528"],["ⓌⒾⓀⓉⓄⓇ",1136,"1 135"]];
const gracze=(t,od=0,ile=99)=>t.map(([nick,poziom,obrazenia],i)=>({miejsce:i+1,nick,poziom,obrazenia})).slice(od,od+ile);
const ekran=(lista,v={})=>({typ:"obrazenia",lewy:{nazwa:"Family ❤️☐❤️☐",moc:"43,98k"},prawy:{nazwa:"Wilki Polnocy",moc:"36,28k"},wynik:"17 - 0",strona:"prawa",gracze:lista,...v});
const baza=()=>L.planImport(null,L.przygotujImport(L.czytajLige(null),[ranking],"2026-12-28"),1);
const id=(l,n)=>L.znajdzGang(L.aktywnySezon(l),n);
const wgraj=(l,ekrany,dzis=DZIS,popraw=d=>d)=>{const d=popraw(L.przygotujImport(l,ekrany,dzis));return {d,l:L.planImport(l,d,2)};};
const poziomy=(t,f)=>t.map((w,i)=>[w[0],f(w[1],i),w[2]]);
const razem=t=>t.reduce((a,w)=>a+w[1],0);

test("ZWIAD reads game numbers and never invents a unit",()=>{
 assert.deepEqual(Z.liczbaZGry("29,36M"),{w:29360000,krok:10000});assert.deepEqual(Z.liczbaZGry("36,28k"),{w:36280,krok:10});
 assert.equal(Z.liczbaZGry("8 727").w,8727);assert.equal(Z.liczbaZGry("8\u00a0727").w,8727);assert.equal(Z.liczbaZGry("908.68 k").w,908680);assert.equal(Z.liczbaZGry("0").w,0);assert.equal(Z.liczbaZGry(1131).w,1131);
 for(const v of ["29,36",29.36,"",null,"-5","1,2,3M","brak"])assert.equal(Z.liczbaZGry(v).w,null,String(v));
 assert.equal(Z.obrazenia(47589000),"47,6 mln");assert.equal(Z.obrazenia(8850000,2),"8,85 mln");assert.equal(Z.obrazenia(100e6),"100 mln");assert.equal(Z.obrazenia(1135),"1,1 tys.");assert.equal(Z.obrazenia(0),"0");assert.equal(Z.tysiace(36278),"36 278");assert.equal(Z.znak(-212),"−212");
});
test("ZWIAD merges two overlapping screens, checks the power and stores a Firestore-safe record",()=>{
 const l0=baza(),{d,l}=wgraj(l0,[ekran(gracze(WILKI,0,11)),ekran(gracze(WILKI,9))]);
 assert.deepEqual(d.bledy,[]);assert.equal(d.zwiady.length,1);assert.equal(d.zwiady[0].gracze.length,20);assert.deepEqual(d.zwiady[0].wynik,[0,17],"result from the scouted side");
 const k=Z.kontrolaZwiadu(d.zwiady[0],L.aktywnySezon(l0));assert.deepEqual([k.blokady,k.uwagi,k.poziomy,k.pelny],[[],[],36278,true]);
 const s=L.aktywnySezon(l),g=id(l,"Wilki Północy"),z=Z.ostatniZwiad(s,g);
 assert.equal(z.moc,36278,"exact sum of levels, not the rounded header");assert.equal(z.pelny,true);assert.equal(z.gracze.length,20);assert.equal(Z.obrazenia(z.dmg),"47,6 mln");assert.equal(Z.procent(z.top3),"87%");assert.equal(z.przeciwnik,"Family ❤️❤️");
 assert.equal(Z.skrotZwiadu(z),"47,6 mln, TOP 3 dało 87% (30.12)");assert.equal(Z.porownanieMocy(s,g).tekst,"mamy o 21% więcej");
 const bezZagniezdzen=(v,wTablicy=false)=>{assert.notEqual(v,undefined);if(Array.isArray(v)){assert.equal(wTablicy,false,"nested array");v.forEach(x=>bezZagniezdzen(x,true));}else if(v&&typeof v==="object")Object.values(v).forEach(x=>bezZagniezdzen(x));};
 bezZagniezdzen(l);assert.ok(JSON.stringify(s.zwiady).length<1200,"one scouting stays small");
 assert.deepEqual(L.aktywnySezon(l).tabele,L.aktywnySezon(l0).tabele);assert.equal(l.rev,l0.rev+1);
});
test("ZWIAD takes the battle day from the schedule and can come together with the ranking",()=>{
 const l0=baza(),s=L.aktywnySezon(l0),g=id(l0,"Wilki Północy");s.mecze["2026-12-29"]={rywal:g,godz:"11:00",wynik:[17,0]};
 assert.equal(L.przygotujImport(l0,[ekran(gracze(WILKI))],DZIS).zwiady[0].dzien,"2026-12-29");
 assert.equal(L.przygotujImport(l0,[ekran(gracze(WILKI))],"2027-01-20").zwiady[0].dzien,"2027-01-20","an old battle is not guessed");
 const inny=ekran(gracze(WILKI),{lewy:{nazwa:"Kruki",moc:"30k"}});assert.equal(L.przygotujImport(l0,[inny],DZIS).zwiady[0].dzien,DZIS);
 // The very first import of a season: gangs do not have their IDs yet.
 const {l}=wgraj(L.czytajLige(null),[ranking,ekran(gracze(WILKI))]);
 const n=L.aktywnySezon(l);assert.deepEqual(Object.keys(n.zwiady),[id(l,"Wilki Północy")]);assert.equal(n.zwiady[id(l,"Wilki Północy")][DZIS].rywal,L.naszId(n));
 assert.match(L.przygotujImport(L.czytajLige(null),[ekran(gracze(WILKI))],DZIS).bledy.join(),/Najpierw wgraj RANKING/);
});
test("ZWIAD tells apart our own list, unknown gangs, sides and two gangs in one go",()=>{
 const l=baza(),p=e=>L.przygotujImport(l,e,DZIS);
 const nasza=p([ekran(gracze(WILKI),{strona:"lewa"})]);assert.equal(nasza.zwiady.length,0);assert.match(nasza.bledy.join(),/obrażenia FAMILY/);
 assert.match(p([ekran(gracze(WILKI),{strona:null})]).bledy.join(),/czyja to lista/);
 const obcy=p([ekran(gracze(WILKI),{prawy:{nazwa:"Zupełnie Inni",moc:"36,28k"}})]);assert.equal(obcy.zwiady[0].gang,null);assert.throws(()=>L.planImport(l,obcy,2),/wybierz gang/);
 const dwa=p([ekran(gracze(WILKI)),ekran(gracze(WILKI.slice(0,5)),{lewy:{nazwa:"Kruki",moc:"9 963"},prawy:{nazwa:"Sępy",moc:"20k"},strona:"lewa",wynik:"9 - 8"})]);
 assert.deepEqual(dwa.zwiady.map(z=>[z.nazwa,z.wynik.join(":"),z.gracze.length]),[["Wilki Polnocy","0:17",20],["Kruki","9:8",5]]);
 const n=L.planImport(l,dwa,2),s=L.aktywnySezon(n);assert.equal(Z.ostatniZwiad(s,id(n,"Kruki")).pelny,true);
 assert.deepEqual(Z.pomiaryMocy(s,id(n,"Sępy")),[{dzien:DZIS,moc:20000,dokladna:false}],"the header also measures the other gang");
});
test("ZWIAD warns about a lost player and blocks incomplete rows",()=>{
 const l=baza(),s=L.aktywnySezon(l),z=(t,v)=>Z.kontrolaZwiadu(L.przygotujImport(l,[ekran(t,v)],DZIS).zwiady[0],s);
 const bez=z(gracze(WILKI).filter(g=>g.miejsce!==5));assert.equal(bez.pelny,false);assert.match(bez.uwagi.join(),/poziomy dają 34 898, a moc to 36 280/);assert.match(bez.uwagi.join(),/brakuje miejsc #5/);
 const g=gracze(WILKI);g[3]={...g[3],obrazenia:"1,93"};assert.match(z(g).blokady.join(),/uzupełnij gracza #4 Delta/);
 g[3]={...g[3],obrazenia:"0"};assert.deepEqual(z(g).blokady,[],"zero is a value, not a gap");assert.match(z(g).uwagi.join(),/#5 ma więcej obrażeń/);
 assert.match(z(gracze(WILKI),{prawy:{nazwa:"Wilki Północy",moc:null}}).uwagi.join(),/Nie odczytano mocy/);
 const rozne=L.przygotujImport(l,[ekran(gracze(WILKI,0,11)),ekran(gracze(poziomy(WILKI,(v,i)=>i===9?v+1:v),9))],DZIS).zwiady[0];assert.match(rozne.uwagi.join(),/Miejsce #10 wygląda inaczej/);
 assert.match(z([]).blokady.join(),/nie odczytano listy/);
});
test("ZWIAD the same battle cannot pretend to be a new one; the same day is replaced",()=>{
 const {l}=wgraj(baza(),[ekran(gracze(WILKI))]),g=id(l,"Wilki Północy");
 assert.throws(()=>wgraj(l,[ekran(gracze(WILKI))],"2026-12-31"),/już zapisana z datą 30\.12/);
 const {d,l:n}=wgraj(l,[ekran(gracze(WILKI.slice(0,19)))]);assert.match(Z.kontrolaZwiadu(d.zwiady[0],L.aktywnySezon(l)).uwagi.join(),/zastąpi zwiad z 30\.12/);
 assert.equal(Z.zwiadyGangu(L.aktywnySezon(n),g).length,1);
 const u=L.planPowiazania(n,{rev:n.rev,sezon:"57",akcja:"usun_zwiad",gang:g,dzien:DZIS});assert.deepEqual(L.aktywnySezon(u).zwiady,{});
 assert.throws(()=>L.planPowiazania(u,{rev:u.rev,sezon:"57",akcja:"usun_zwiad",gang:g,dzien:DZIS}),/już nie ma/);
 assert.throws(()=>L.planImport({...l,rev:9},d,2),/Ktoś zmienił/);
});
// Two weeks later: levels up, one player renamed, one left, one joined.
const POZNIEJ=(()=>{const t=poziomy(WILKI,v=>v+20).map(w=>[...w]);t[5][0]="RobertPL";t[19]=["Nowy Zenek",1900,"900"];t[0][2]="31M";return t;})();
const drugi=(l,t=POZNIEJ,dzien="2027-01-13")=>wgraj(l,[ekran(gracze(t),{lewy:{nazwa:"Kruki",moc:"30k"},prawy:{nazwa:"Wilki Północy",moc:(razem(t)/1000).toFixed(2).replace(".",",")+"k"}})],dzien).l;
test("ZWIAD proposes the same player, waits for the answer and splits growth only when sure",()=>{
 const l=drugi(wgraj(baza(),[ekran(gracze(WILKI))]).l),g=id(l,"Wilki Północy"),s=L.aktywnySezon(l),q=Z.pytaniaNicki(s,g);
 assert.deepEqual(q.map(p=>[p.stary.nick,p.nowy.nick,p.powod]),[["ⱤØBERT","RobertPL","nick"]]);
 const w=Z.wzrostGangu(s,g);assert.equal(w.delta,razem(POZNIEJ)-36278);assert.equal(w.poziomy,null,"no split while a question is open");assert.equal(w.my,null);
 const akcja=(x,decyzja,a=q[0].a,b=q[0].b)=>L.planPowiazania(x,{rev:x.rev,sezon:"57",akcja:"nick",gang:g,a,b,decyzja});
 const tak=akcja(l,"ten_sam"),t=Z.wzrostGangu(L.aktywnySezon(tak),g);
 assert.deepEqual(Z.pytaniaNicki(L.aktywnySezon(tak),g),[]);assert.deepEqual([t.poziomy,t.sklad,t.doszlo,t.odeszlo],[19*20,1900-1136,1,1]);assert.equal(t.poziomy+t.sklad,t.delta);
 const nie=akcja(l,"inny"),r=Z.wzrostGangu(L.aktywnySezon(nie),g);assert.deepEqual(Z.pytaniaNicki(L.aktywnySezon(nie),g),[]);assert.deepEqual([r.poziomy,r.doszlo,r.odeszlo],[18*20,2,2]);
 assert.equal(Z.pytaniaNicki(L.aktywnySezon(akcja(tak,"cofnij")),g).length,1,"an answer can be taken back");
 assert.throws(()=>akcja(l,"ten_sam","delta","echo"),/dwie osoby/);assert.throws(()=>akcja(l,"ten_sam","delta","nieznany"),/Nie znam/);assert.throws(()=>akcja(l,"cos"),/Nieznana operacja/);
});
test("ZWIAD decorated fonts are the same nick and a level-only guess must be unique",()=>{
 const t=poziomy(WILKI,v=>v+3).map(w=>[...w]);t[19][0]="WIKTOR";t[2][0]="漢字";
 const l=drugi(wgraj(baza(),[ekran(gracze(WILKI))]).l,t,"2027-01-02"),g=id(l,"Wilki Północy");
 assert.deepEqual(Z.pytaniaNicki(L.aktywnySezon(l),g).map(p=>[p.stary.nick,p.nowy.nick,p.powod]),[["WP™Cezar","漢字","poziom"]]);
 const dwa=t.map(w=>[...w]);dwa[8]=["甲",1479,dwa[8][2]];dwa[12]=["乙",1479,dwa[12][2]];
 const m=drugi(wgraj(baza(),[ekran(gracze(WILKI))]).l,dwa,"2027-01-02");
 assert.deepEqual(Z.pytaniaNicki(L.aktywnySezon(m),g).map(p=>p.nowy.nick),["漢字"],"two equal candidates are never guessed");
});
test("ZWIAD growth compares us only on nearby days and marks rounded readings",()=>{
 let l=wgraj(baza(),[ekran(gracze(WILKI))]).l;l=wgraj(l,[ekran(gracze(poziomy(WILKI.slice(0,18),v=>v+5)),{lewy:{nazwa:"Family",moc:"44,88k"},prawy:{nazwa:"Wilki Północy",moc:"36,90k"}})],"2027-01-13").l;
 const w=Z.wzrostGangu(L.aktywnySezon(l),id(l,"Wilki Północy"));
 assert.equal(w.my,900);assert.equal(w.jest,36900,"incomplete list falls back to the header");assert.equal(w.dokladny,false);assert.equal(w.poziomy,null);assert.equal(w.dni,14);
 assert.equal(Z.wzrostGangu(L.aktywnySezon(l),id(l,"Orły")),null);
});
test("ZWIAD keeps old documents working and Gangus never names a player",()=>{
 const l=baza(),s=L.aktywnySezon(l);assert.equal("zwiady" in s,false);assert.equal(Z.ostatniZwiad(s,"g1"),null);assert.deepEqual(Z.pytaniaNicki(s,"g1"),[]);
 const n=wgraj(l,[ekran(gracze(WILKI))]).l,q=L.aktywnySezon(n),g=id(n,"Wilki Północy"),rywal=L.ostatniaTabela(q).find(x=>x.id===g);
 for(let i=1;i<=28;i++){
  const dzis="2027-01-"+String(i).padStart(2,"0"),p=gangusRadzi({sytuacja:L.sytuacja(q),mecz:{dzien:dzis,rywal:g},rywal,dzis,zwiad:Z.ostatniZwiad(q,g)}),t=p.filter(x=>x.id.startsWith("zwiad"));
  assert.deepEqual(t.map(x=>x.id),["zwiad_jeden","zwiad_widzowie"]);assert.match(t[1].tekst,/11 z 20/);
  for(const [nick] of WILKI)assert.ok(!p.some(x=>x.tekst.includes(nick)));
 }
});
// Layout seen in the game: a gang badge before every nick, read differently on different days.
test("ZWIAD gang badges and decorated letters do not multiply questions",()=>{
 assert.equal(Z.kluczGracza("SpaⓇWilk"),Z.kluczGracza("Spa®️ Wilk"));assert.equal(Z.kluczGracza("TR™Kot"),Z.kluczGracza("TRKot"));assert.equal(Z.kluczGracza("ⓌⒾⓀⓉⓄⓇ"),"wiktor");
 assert.equal(Z.kluczGracza("©ᴍᴀᴊᴀ"),Z.kluczGracza("ⒸMAJA"));assert.equal(Z.kluczGracza("₩ł₮₵ⱧɆⱤ"),"wltcher");assert.notEqual(Z.kluczGracza("★★"),"");
 const nicki=["Romuald","Kosma","Celina","Rumcajs","Shiba","Anabela","Worek","Licho","Malina","Satyna","Pirat","Mika","Sajgon","Dozorca","Wariat","Cwaniak","Kajtek","Tomasz","Olgierd","Zenon"];
 const t=nicki.map((n,i)=>["SpaⓇ"+n,2000+i*37,(30-i)+"M"]),p=t.map(([n,l,d],i)=>[i===12?"Spa®Satyr":n.replace("Ⓡ","®"),i===12?2600:l+9,d]);
 const l=drugi(wgraj(baza(),[ekran(gracze(t),{prawy:{nazwa:"Wilki Północy",moc:(razem(t)/1000).toFixed(2).replace(".",",")+"k"}})]).l,p,"2027-01-03"),g=id(l,"Wilki Północy"),s=L.aktywnySezon(l),w=Z.wzrostGangu(s,g);
 assert.deepEqual(Z.pytaniaNicki(s,g),[],"a leaver and a newcomer sharing only the gang tag are not a pair");
 assert.deepEqual([w.poziomy,w.doszlo,w.odeszlo],[19*9,1,1]);
});
test("ZWIAD a header a few levels ahead of the list is still a complete list",()=>{
 const l=baza(),z=m=>Z.kontrolaZwiadu(L.przygotujImport(l,[ekran(gracze(WILKI),{prawy:{nazwa:"Wilki Północy",moc:m}})],DZIS).zwiady[0],L.aktywnySezon(l)).pelny;
 assert.equal(z("36,30k"),true);assert.equal(z("36,35k"),false);
});
