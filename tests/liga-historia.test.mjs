import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../src/liga.mjs";
import * as Z from "../src/ligaZwiad.mjs";
import * as H from "../src/ligaHistoria.mjs";
import {gangusRadzi} from "../src/gangus.mjs";
import {warsawDay} from "../src/calendarEvents.mjs";
// Synthetic gangs and players. Season 57 ends on 2.01, the owner resets that afternoon, 58 starts later.
const t=(d,h="16:30")=>Date.parse(d+"T"+h+":00+01:00");
const S57=["Orły","Family ❤️❤️","Wilki Północy","Kruki","Żmije","Sępy"],S58=["Wilki Polnocy","Family ❤️","Orły","Nowi","Kruki PL","Lisy"];
const rank=(sezon,nazwy,k=10,p=150)=>({typ:"ranking",sezon,gangi:nazwy.map((nazwa,i)=>({pozycja:i+1,nazwa,korony:Math.max(0,k-i),punkty:Math.max(0,p-i*5),nasz:nazwa.startsWith("Family")}))});
const GR=[["Alfa",3000,"29M"],["Bravo",2500,"8M"],["Cezar",2200,"3M"],["Delta",2100,"900k"]];
const moc=g=>String(g.reduce((a,x)=>a+x[1],0));
const dmg=(gang,g,{my="44,00k",rywal="Family ❤️❤️",wynik="17 - 0"}={})=>({typ:"obrazenia",lewy:{nazwa:rywal,moc:my},prawy:{nazwa:gang,moc:moc(g)},wynik,strona:"prawa",gracze:g.map(([nick,poziom,obrazenia],i)=>({miejsce:i+1,nick,poziom,obrazenia}))});
const wgraj=(l,ekrany,dzien,{koniec=null,ts=t(dzien,"12:00"),popraw=d=>d}={})=>L.planImport(l,popraw(L.przygotujImport(l,ekrany,dzien,koniec)),ts);
const id=(l,n,k=l.aktywny)=>L.znajdzGang(l.sezony[k],n);
function sezon57(koniec="2027-01-02"){
 let l=wgraj(L.czytajLige(null),[rank(57,S57)],"2026-12-29",{koniec});
 l=wgraj(l,[dmg("Wilki Północy",GR)],"2026-12-30");
 return L.planImport(l,{rev:l.rev,numer:57,ranking:[],mecze:[{dzien:"2026-12-30",rywal:id(l,"Wilki Północy"),wynik:[17,0],godz:"11:00"},{dzien:"2027-01-01",rywal:id(l,"Kruki"),wynik:[5,12]},{dzien:"2027-01-02",rywal:id(l,"Żmije"),godz:"09:00"}]},t("2027-01-01"));
}
const RESET=[{sezon:"2.01.2027",data:t("2027-01-02"),walki:[{id:"c1",nazwa:"Turniejowi - Walka 20",data:"2026-12-22T19:00:00Z",wygrana:true},{id:"w9",nazwa:"Wilki Północy - Walka 9",data:"2026-12-20T19:00:00Z",wygrana:false}]}];
const nowy=(l,ekrany=[],nazwy=S58)=>wgraj(l,[rank(58,nazwy,0,0),...ekrany],"2027-01-04",{koniec:"2027-02-01"});

test("HISTORIA the reset closes the league without touching its data, other dates close nothing",()=>{
 const l=sezon57(),s=L.aktywnySezon(l),z=(a,dzis="2027-01-02",x=s)=>L.zamkniecieSezonu(x,a,warsawDay,dzis);
 assert.equal(z([]),null);assert.equal(z(RESET),"reset");assert.equal(z([],"2027-01-03"),"koniec");assert.equal(z(null),null);
 for(const d of ["2026-12-03","2026-12-20","2027-01-30"])assert.equal(z([{data:t(d),walki:[]}]),null,d);
 assert.equal(z([{data:"zly"},{}]),null);assert.equal(L.zamkniecieSezonu(null,RESET,warsawDay,"2027-01-02"),null);
 // Without the known last day: closed by a reset after the last table, not by the reset that opened this season.
 const bez=L.aktywnySezon(sezon57(null));assert.equal(z(RESET,"2027-01-10",bez),"reset");assert.equal(z([],"2027-02-10",bez),null);
 const n=nowy(l),s58=L.aktywnySezon(n);assert.equal(n.aktywny,"58");assert.equal(z(RESET,"2027-01-04",s58),null,"the new season is open");
 const bez58=wgraj(l,[rank(58,S58,0,0)],"2027-01-02",{ts:t("2027-01-02","18:00")});assert.equal(z(RESET,"2027-01-02",L.aktywnySezon(bez58)),null);
 // The final table uploaded after the reset still belongs to the closed season.
 const final=wgraj(l,[rank(57,S57,11,160)],"2027-01-02",{ts:t("2027-01-02","20:00")});assert.equal(z(RESET,"2027-01-02",L.aktywnySezon(final)),"reset");
 assert.deepEqual(L.sezonyArchiwum(l,[],warsawDay,"2027-01-02"),[]);assert.deepEqual(L.sezonyArchiwum(l,RESET,warsawDay,"2027-01-02"),["57"]);assert.deepEqual(L.sezonyArchiwum(n,RESET,warsawDay,"2027-01-04"),["57"]);
});
test("HISTORIA nothing assumes the closed season when a screenshot hides its number",()=>{
 const l=sezon57(),bez={...rank(58,S58,0,0),sezon:null};
 assert.equal(L.przygotujImport(l,[bez],"2027-01-04").numer,57);
 const d=L.przygotujImport(l,[bez],"2027-01-04",null,null);assert.equal(d.numer,null);assert.throws(()=>L.planImport(l,d,1),/Podaj numer sezonu/);
});
test("HISTORIA tournaments and results of a closed season come from its archived battles",()=>{
 let l=sezon57();l=L.planPowiazania(l,{rev:l.rev,sezon:"57",akcja:"turniej",nazwa:"Turniejowi"});
 const s=L.aktywnySezon(l),p=w=>L.podsumowanieSezonu(l,"57",w,warsawDay,"2027-01-02",true);
 assert.equal(p([]).turnieje,null);const a=p(L.walkiDlaSezonu(s,[],RESET,warsawDay));assert.deepEqual(a.turnieje,{ile:1,wygrane:1});assert.equal(a.zakonczony,true);assert.equal(a.niepelny,true);
 assert.deepEqual(L.walkiDlaSezonu(s,[1],[],warsawDay),[1]);
 assert.deepEqual(L.aktywnySezon(nowy(l)).turniej,[{k:"turniejowi",nazwa:"Turniejowi"}]);
 assert.equal(L.aktywnySezon(nowy(l,[],[...S58.slice(0,5),"Turniejowi"])).turniej,undefined,"a former tournament gang plays in our league now");
});
test("HISTORIA known gangs join by confirmed spellings only, both ways unambiguous",()=>{
 const l=nowy(sezon57()),w=H.powiazaniaGangow(l,"58");
 assert.deepEqual(w[id(l,"Orły")],[{sezon:"57",id:id(l,"Orły","57")}]);assert.equal(w[id(l,"Nowi")],undefined);assert.equal(w[id(l,"Kruki PL")],undefined,"similar is not the same");
 assert.deepEqual(w[L.naszId(L.aktywnySezon(l))].map(x=>x.sezon),["57"]);
 // Similar name: one question, yes joins, no is remembered and can be taken back.
 const q=H.pytaniaGangi(l,"58");assert.deepEqual(q.map(p=>[p.nazwa,p.stary.nazwa,p.stary.sezon]),[["Kruki PL","Kruki","57"]]);
 const akcja=(x,r)=>L.planPowiazania(x,{rev:x.rev,sezon:"58",...r}),g=q[0].gang;
 const tak=akcja(l,{akcja:"polacz",gang:g,nazwa:"Kruki"});assert.deepEqual(H.pytaniaGangi(tak,"58"),[]);assert.equal(H.powiazaniaGangow(tak,"58")[g][0].id,id(l,"Kruki","57"));
 const nie=akcja(l,{akcja:"nowy_gang",gang:g});assert.deepEqual(H.pytaniaGangi(nie,"58"),[]);assert.equal(H.powiazaniaGangow(nie,"58")[g],undefined);assert.equal(H.pytaniaGangi(akcja(nie,{akcja:"znany_gang",gang:g}),"58").length,1);
 const orly=id(l,"Orły"),bezOrlow=akcja(l,{akcja:"nowy_gang",gang:orly});assert.equal(H.powiazaniaGangow(bezOrlow,"58")[orly],undefined,"the same name can be a different gang");
 assert.throws(()=>akcja(l,{akcja:"nowy_gang",gang:"brak"}),/Nieznany gang/);assert.throws(()=>akcja(l,{akcja:"nowy_gang",gang:L.naszId(L.aktywnySezon(l))}),/Nieznany gang/);
 // A renamed gang is linked by hand; only gangs with something to remember are offered.
 assert.deepEqual(H.wolneGangi(l,"58").map(x=>x.nazwa),["Kruki"]);
 const reka=akcja(l,{akcja:"polacz",gang:id(l,"Lisy"),nazwa:"Kruki"});assert.equal(H.powiazaniaGangow(reka,"58")[id(l,"Lisy")][0].id,id(l,"Kruki","57"));
 // Two current gangs claiming one old gang: nobody gets it.
 const spor=JSON.parse(JSON.stringify(l));spor.sezony[58].gangi[id(l,"Nowi")].klucze.push(...l.sezony[57].gangi[id(l,"Orły","57")].klucze);const sp=H.powiazaniaGangow(spor,"58");assert.equal(sp[orly],undefined);assert.equal(sp[id(l,"Nowi")],undefined);
 assert.deepEqual(H.powiazaniaGangow(l,"57"),{});assert.equal(H.zHistoria(L.czytajLige(null)),null);
});
test("HISTORIA spellings and corrected names move to the next season, game renames do not",()=>{
 let l=sezon57();const sz=(nazwa,akcja,gang)=>{l=L.planPowiazania(l,{rev:l.rev,sezon:"57",akcja,gang:id(l,gang),nazwa});};
 sz("WP stare","polacz","Wilki Północy");sz("Orzełki","zmien","Orły");
 const n=nowy(l),s=L.aktywnySezon(n);
 assert.equal(L.znajdzGang(s,"WP stare"),id(n,"Wilki Polnocy"));assert.equal(s.gangi[id(n,"Orły")].nazwa,"Orzełki");
 const reczna=wgraj(l,[rank(58,S58,0,0)],"2027-01-04",{popraw:d=>{d.ranking[2].nazwa="Orły Nowe";return d;}});assert.equal(L.aktywnySezon(reczna).gangi[id(reczna,"Orły Nowe")].nazwa,"Orły Nowe","a name typed now wins");
 // An inherited spelling never takes the name of another gang in the same table.
 const kol=nowy(l,[],[...S58.slice(0,5),"WP stare"]);assert.notEqual(id(kol,"WP stare"),id(kol,"Wilki Polnocy"));assert.ok(id(kol,"WP stare"));
 // Renamed in the game in 57 and back in 58: the current name stays.
 const r=JSON.parse(JSON.stringify(sezon57())),o=r.sezony[57].gangi[id(r,"Orły")];o.dawne=["Orły"];o.nazwa="Jastrzębie";o.klucze.push("jastrzebie");const rn=nowy(r);assert.equal(L.aktywnySezon(rn).gangi[id(rn,"Orły")].nazwa,"Orły");
});
test("HISTORIA an old scouting is shown as old until a new one arrives, then serves as the starting point",()=>{
 const l=nowy(sezon57()),g=id(l,"Wilki Polnocy"),w=H.zHistoria(l),z=Z.ostatniZwiad(w,g);
 assert.deepEqual([z.sezon,z.dzien,z.przeciwnik],[57,"2026-12-30","Family ❤️"]);assert.match(Z.skrotZwiadu(z),/\(30\.12, sezon 57\)$/);
 assert.equal(Z.ostatniZwiad(L.aktywnySezon(l),g),null,"the saved season is untouched");
 assert.equal(Z.wzrostGangu(w,g),null);assert.deepEqual(Z.pytaniaNicki(w,g),[]);
 assert.match(Z.porownanieMocy(w,g).tekst,/mamy o 349% więcej/,"compared with our power from the same days");
 const t2=[["Alfa",3050,"31M"],["Brawo",2540,"9M"],["Delta",2130,"1M"],["Echo",1500,"10k"]];
 const n=wgraj(l,[dmg("Wilki Polnocy",t2,{rywal:"Orły",my:"20k"})],"2027-01-08"),nw=H.zHistoria(n),q=Z.pytaniaNicki(nw,g);
 assert.equal(Z.ostatniZwiad(nw,g).sezon,null);assert.deepEqual(q.map(p=>[p.stary.nick,p.nowy.nick]),[["Bravo","Brawo"]]);
 const wz=Z.wzrostGangu(nw,g);assert.deepEqual([wz.od,wz.sezon,wz.delta,wz.poziomy],["2026-12-30",57,9220-9800,null]);
 assert.equal(Z.porownanieMocy(nw,g),null,"our old power is not compared with their new one");
 // The answer is written in the current season and the old one stays byte for byte.
 const po=L.planPowiazania(n,{rev:n.rev,sezon:"58",akcja:"nick",gang:g,a:q[0].a,b:q[0].b,decyzja:"ten_sam"}),pw=Z.wzrostGangu(H.zHistoria(po),g);
 assert.deepEqual([pw.poziomy,pw.doszlo,pw.odeszlo],[120,1,1]);assert.equal(JSON.stringify(po.sezony[57]),JSON.stringify(l.sezony[57]));
 assert.throws(()=>L.planPowiazania(n,{rev:n.rev,sezon:"58",akcja:"nick",gang:g,a:"alfa",b:"cezar",decyzja:"ten_sam"}),/dwie osoby/);
 assert.throws(()=>L.planPowiazania(n,{rev:n.rev,sezon:"58",akcja:"usun_zwiad",gang:g,dzien:"2026-12-30"}),/już nie ma/,"old scoutings cannot be removed from here");
});
test("HISTORIA the battle already scouted in the previous season is not saved again as a new one",()=>{
 const l=sezon57();assert.throws(()=>nowy(l,[dmg("Wilki Polnocy",GR)]),/już zapisana z datą 30\.12 w sezonie 57\. Pomiń ten zwiad/);
 const n=nowy(l),d=L.przygotujImport(n,[dmg("Wilki Polnocy",GR)],"2027-01-05"),s=L.aktywnySezon(n);
 assert.match(Z.kontrolaZwiadu(d.zwiady[0],s,H.zHistoria(n)).blokady.join(),/w sezonie 57/);assert.deepEqual(Z.kontrolaZwiadu(d.zwiady[0],s).blokady,[]);
});
test("HISTORIA results with a known gang count across seasons, once each, and never from a tournament",()=>{
 const l=nowy(sezon57()),g=id(l,"Wilki Polnocy"),h=(a=RESET,walki=[])=>L.historiaRywala(l,"58",g,walki,a,warsawDay,"2027-01-20");
 assert.deepEqual(h().map(x=>[x.dzien,x.wygrana,x.sezon]),[["2026-12-20",false,57],["2026-12-30",true,57]]);assert.equal(h([]).length,1,"without archived battles only league results");
 assert.deepEqual(h(RESET,[{id:"n",nazwa:"Wilki Polnocy - Walka 3",data:"2027-01-10T19:00:00Z",wygrana:true}]).map(x=>x.sezon||"teraz"),[57,57,"teraz"]);
 assert.deepEqual(L.historiaRywala(l,"58",id(l,"Nowi"),[],RESET,warsawDay,"2027-01-20"),[]);
 const s=L.aktywnySezon(l),p=gangusRadzi({sytuacja:L.sytuacja(s),mecz:{dzien:"2027-01-05",rywal:g},rywal:L.ostatniaTabela(s).find(x=>x.id===g),historia:h(),dzis:"2027-01-05",zwiad:Z.ostatniZwiad(H.zHistoria(l),g)});
 assert.ok(p.some(x=>x.id==="powtorka"));for(const x of p)assert.doesNotMatch(x.tekst,/undefined|null|NaN/);
});
test("HISTORIA three seasons: the newest scouting wins, a gap season is bridged and saves stay Firestore-safe",()=>{
 const a=nowy(sezon57()),b=wgraj(a,[rank(59,["Orły","Family","Wilki Północy"],0,0)],"2027-02-04",{koniec:"2027-03-04"}),w=H.powiazaniaGangow(b,"59");
 assert.deepEqual(w[id(b,"Wilki Północy")].map(x=>x.sezon),["58","57"]);assert.equal(Z.ostatniZwiad(H.zHistoria(b),id(b,"Wilki Północy")).sezon,57);
 assert.deepEqual(H.pytaniaGangi(b,"59"),[]);
 const ok=(v,w=false)=>{assert.notEqual(v,undefined);if(Array.isArray(v)){assert.equal(w,false);v.forEach(x=>ok(x,true));}else if(v&&typeof v==="object")Object.values(v).forEach(x=>ok(x));};ok(b);
 // Older code reading the new document: same format, same version.
 assert.equal(b.v,1);assert.doesNotThrow(()=>L.czytajLige(b));
});
