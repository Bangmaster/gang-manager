import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../src/liga.mjs";
import {gangusRadzi,epitafium} from "../src/gangus.mjs";
import {warsawDay} from "../src/calendarEvents.mjs";
// Season 57 table and schedule as printed by the game; only gang names, no players.
const T=[["✗13♥ᵃˢⁱᵃⁿHERσES✗",26,442],["Spa®tans",24,404],["Blood☆Ravens",23,391],["P⭕rnZoo",21,358],["Family ❤️❤️",19,324],["©️CosaNostra",17,289],["Trudnee Sprawy",15,254],["Два ствола",15,247],["GoodJob",11,189],["Синяки⚔️UA⚔️",10,179],["Happy☆Trip",8,134],["Ӈ Ƭ",5,82],["ROZTENTEGOWANI",5,72],["TeBo Team",4,89],["Polo",3,48],["koszmarnesprawy",2,33]];
const rows=(t=T,od=0,ile=99)=>t.map(([nazwa,korony,punkty],i)=>({pozycja:i+1,nazwa,korony,punkty,nasz:nazwa.startsWith("Family")})).slice(od,od+ile);
const naglowek={sezon:57,nazwaSezonu:"New Valhalla",dywizja:1};
const ranking=(...a)=>({typ:"ranking",...naglowek,gangi:rows(...a)});
const bitwy=(dzien,walki)=>({typ:"bitwy",...naglowek,dzien,walki:walki.map(([lewy,prawy,srodek,ucieta])=>({lewy,prawy,srodek,ucieta:ucieta===true}))});
const DZIS="2026-12-29",TERAZ=Date.parse("2026-12-29T22:30:00Z");
const JUTRO=bitwy("Jutro",[["P⭕rnZoo","✗13♥ᵃˢⁱᵃⁿHERσES✗","11:00"],["Polo","koszmarnesprawy","11:00"],["GoodJob","Ӈ Ƭ","11:00"],["Spa®☐tans","©☐CosaNostra","11:00"],["Два ствола","ROZTENTEGOWANI","11:00"],["Happy☆Trip","Blood☆Ravens","11:00"],["Синяки⚔️☐UA⚔️☐","TeBo Team","11:00"],["Trudnee","Family","",true]]);
const DZISIAJ=bitwy("Dzisiaj",[["P⭕rnZoo","TeBo Team","17 - 0"],["Polo","Blood☆Ravens","0 - 17"],["GoodJob","Family ❤️☐❤️☐","2 - 15"]]);
const S31=bitwy("31.12.2026",[["Два ствола","Family ❤️☐❤️☐","11:00"]]),S02=bitwy("02.01.2027",[["P⭕rnZoo","Family ❤️☐❤️☐","09:00"]]);
const pusta=L.czytajLige(null);
const importuj=(liga,ekrany,dzis=DZIS,popraw=d=>d)=>{const d=popraw(L.przygotujImport(liga,ekrany,dzis));return {d,liga:L.planImport(liga,d,1)};};
const pelna=()=>importuj(pusta,[ranking(T,0,9),ranking(T,7),JUTRO,DZISIAJ,S31,S02]).liga;

test("LIGA names keep every alphabet and ignore decorations",()=>{
 assert.equal(L.kluczGangu("Family ❤️☐❤️☐"),"family");
 assert.equal(L.kluczGangu("Blood☆Ravens"),L.kluczGangu("Blood Ravens"));
 assert.equal(L.kluczGangu("Два ствола"),"дваствола");
 assert.notEqual(L.kluczGangu("Ӈ Ƭ"),"");
 assert.equal(L.kluczGangu("★★"),"★★");
 assert.ok(L.podobienstwo("13","13asianheroes")>=0.6);
 assert.ok(L.podobienstwo("Polo","GoodJob")<0.6);
});
test("LIGA first import merges overlapping ranking screens and all schedule days in one go",()=>{
 const {d,liga}=importuj(pusta,[ranking(T,0,9),ranking(T,7),JUTRO,DZISIAJ,S31,S02]);
 assert.deepEqual(d.bledy,[]);assert.deepEqual(d.uwagi,[]);assert.equal(d.ranking.length,16);
 assert.deepEqual(d.mecze.map(m=>[m.dzien,m.godz,m.zrodlo,m.wynik]),[["2026-12-29",null,"nazwa",[15,2]],["2026-12-30","11:00","eliminacja",null],["2026-12-31","11:00","nazwa",null],["2027-01-02","09:00","nazwa",null]]);
 const s=L.aktywnySezon(liga),t=L.ostatniaTabela(s);
 assert.equal(liga.aktywny,"57");assert.equal(liga.rev,1);assert.equal(t.length,16);
 assert.equal(s.gangi[L.naszId(s)].nazwa,"Family ❤️❤️");
 assert.equal(s.gangi[s.mecze["2026-12-30"].rywal].nazwa,"Trudnee Sprawy","worked out from the seven visible pairs");
 assert.equal(L.poczatekSezonu(s),"2026-12-03");
 const x=L.sytuacja(s);assert.deepEqual([x.my.poz,x.strata,x.przewaga,x.wyzej.nazwa,x.nizej.nazwa],[5,2,2,"P⭕rnZoo","©️CosaNostra"]);
});
test("LIGA never guesses: hidden battle, missing table, conflicting numbers and bad rows are reported",()=>{
 const s=L.aktywnySezon(pelna()),g=L.gangiDoTerminarza(s);
 assert.match(L.odczytajMecz(bitwy("Jutro",JUTRO.walki.slice(0,5).map(w=>[w.lewy,w.prawy,w.srodek])),g,DZIS).blad,/ucięta/);
 assert.match(L.odczytajMecz({...JUTRO,dzien:"Pojutrze"},g,DZIS).blad,/dnia/);
 assert.match(L.odczytajMecz(JUTRO,[],DZIS).blad,/RANKING/);
 assert.throws(()=>L.planImport(pusta,{...L.przygotujImport(pusta,[ranking()],DZIS),ranking:[],mecze:[]},1),/Nie ma czego/);
 const k=L.scalRanking([ranking(T,0,3),{typ:"ranking",gangi:[{pozycja:3,nazwa:"Blood☆Ravens",korony:28,punkty:391}]}]);
 assert.match(k.uwagi[0],/#3/);
 const bez=T.map(r=>[...r]);bez[4]=["Family ❤️❤️",null,324];
 assert.throws(()=>importuj(pusta,[ranking(bez)]),/Uzupełnij dane: #5/);
 assert.throws(()=>importuj(pusta,[ranking(T.filter(r=>!r[0].startsWith("Family")))]),/Brakuje naszego gangu/);
 const zero=L.przygotujImport(pusta,[ranking([["A",0,0],["Family",0,0]])],DZIS);
 assert.deepEqual(L.kontrolaTabeli(zero.ranking,null,DZIS),{blokady:[],uwagi:[]},"zero is a value, not missing data");
 assert.match(L.przygotujImport(pusta,[ranking(),{...ranking(),sezon:58}],DZIS).bledy[0],/różnych sezonów/);
});
test("LIGA suspicious but possible numbers only warn",()=>{
 const l=pelna(),mniej=T.map(r=>[...r]);mniej[2]=["Blood☆Ravens",22,380];mniej[15]=["koszmarnesprawy",3,20];
 const d=L.przygotujImport(l,[ranking(mniej)],"2026-12-30"),k=L.kontrolaTabeli(d.ranking,L.aktywnySezon(l),"2026-12-30");
 assert.deepEqual(k.blokady,[]);
 assert.ok(k.uwagi.some(u=>/Blood.*mniej koron/.test(u)));assert.ok(k.uwagi.some(u=>/koszmarnesprawy: za mało punktów/.test(u)));
 const luka=L.kontrolaTabeli(L.dopasujWiersze(null,L.scalRanking([ranking(T,3)]).wiersze),null,DZIS);assert.match(luka.uwagi[0],/#1, #2, #3/);
});
test("LIGA renamed gang needs one confirmation and keeps its history",()=>{
 const l=pelna(),polo=L.znajdzGang(L.aktywnySezon(l),"Polo"),nowe=T.map(r=>[...r]);nowe[14]=["Bez Litości",3,50];
 const d=L.przygotujImport(l,[ranking(nowe)],"2026-12-30");
 assert.deepEqual([d.ranking[14].id,d.ranking[14].propozycja,d.ranking[14].powod],[null,polo,"brakujacy"]);
 assert.throws(()=>L.planImport(l,d,2),/Potwierdź, który to gang: #15/);
 d.ranking[14].id=polo;const n=L.aktywnySezon(L.planImport(l,d,2));
 assert.equal(n.gangi[polo].nazwa,"Bez Litości");assert.deepEqual(n.gangi[polo].dawne,["Polo"]);
 assert.equal(L.znajdzGang(n,"Polo"),polo);assert.equal(L.znajdzGang(n,"Bez Litości"),polo);
 assert.equal(L.przygotujImport({...l,sezony:{57:n}},[ranking(nowe)],"2026-12-31").ranking.every(w=>w.id),true,"asked only once");
 // Two renamed at once: no automatic hint, only the list.
 nowe[13]=["Zupełnie Inni",4,89];const dwa=L.przygotujImport(l,[ranking(nowe)],"2026-12-30").ranking;
 assert.deepEqual(dwa.slice(13,15).map(w=>w.propozycja),[null,null]);
 // Lower points than before cannot be the same gang.
 nowe[13]=T[13];nowe[14]=["Bez Litości",2,30];assert.equal(L.przygotujImport(l,[ranking(nowe)],"2026-12-30").ranking[14].propozycja,null);
});
test("LIGA a slightly different reading is remembered without renaming",()=>{
 const l=pelna(),t=T.map(r=>[...r]);t[1]=["SpaRtans",24,404];
 const {d,liga}=importuj(l,[ranking(t)],"2026-12-30",d=>{const w=d.ranking[1];assert.equal(w.powod,"podobna");w.id=w.propozycja;return d;});
 const s=L.aktywnySezon(liga);assert.equal(s.gangi[d.ranking[1].id].nazwa,"Spa®tans");assert.deepEqual(s.gangi[d.ranking[1].id].dawne,[]);
 assert.equal(L.znajdzGang(s,"SpaRtans"),d.ranking[1].id);
});
test("LIGA saves atomically against the current revision, replaces a day and keeps known results",()=>{
 const l=pelna(),d=L.przygotujImport(l,[ranking()],DZIS);
 assert.throws(()=>L.planImport({...l,rev:5},d,2),/Ktoś zmienił/);
 const n=L.planImport(l,d,2),s=L.aktywnySezon(n);
 assert.equal(L.dniTabel(s).length,1);assert.equal(l.rev,1,"the previous state is untouched");
 const bez=L.planImport(n,{rev:n.rev,numer:57,ranking:[],mecze:[{dzien:DZIS,godz:null,rywal:s.mecze[DZIS].rywal,wynik:null}]},3);
 assert.deepEqual(L.aktywnySezon(bez).mecze[DZIS].wynik,[15,2]);
 assert.throws(()=>L.planImport(n,{rev:n.rev,numer:57,ranking:[],mecze:[{dzien:DZIS,rywal:L.naszId(s)}]},3),/Wybierz rywala/);
 assert.throws(()=>L.planImport(n,{rev:n.rev,numer:58,ranking:[],mecze:[{dzien:DZIS,rywal:"g1"}]},3),/Wybierz rywala|RANKING/);
 assert.throws(()=>L.czytajLige({v:2,rev:1,aktywny:null,sezony:{}}),/nieznany format/);
 const stary=importuj(n,[{...ranking(),sezon:56}],"2026-12-01").liga;assert.equal(stary.aktywny,"57","an older season never becomes current");
 const nowy=importuj(n,[{...ranking(),sezon:58}],"2027-01-03").liga;assert.equal(nowy.aktywny,"58");assert.ok(nowy.sezony[57]);
});
const walka=(nazwa,data,wygrana)=>({id:nazwa,nazwa,data,wygrana,gracze:[]});
const WALKI=[walka("Trudnee Sprawy - Walka 14","2026-12-15T20:00:00Z",true),walka("13 - Walka 19","2026-12-21T20:00:00Z",false),walka("Tebo Team - Walka 20","2026-12-22T20:00:00Z",false),walka("Polo - Walka 3","2026-11-10T20:00:00Z",false),walka("GoodJob - Walka 29","2026-12-29T19:00:00Z",true)];
test("LIGA links old battle names, separates seasons and can undo a wrong link",()=>{
 const l=pelna(),s=L.aktywnySezon(l),id=n=>L.znajdzGang(s,n);
 assert.deepEqual(L.niepowiazaneNazwy(s,WALKI,warsawDay),[{klucz:"13",nazwa:"13",walki:[19],propozycja:id(T[0][0])}],"November Polo belongs to an earlier season");
 const n=L.planPowiazania(l,{rev:l.rev,sezon:"57",gang:id(T[0][0]),nazwa:"13",akcja:"polacz"}),ns=L.aktywnySezon(n);
 assert.deepEqual(L.niepowiazaneNazwy(ns,WALKI,warsawDay),[]);
 assert.deepEqual(L.historiaZ(ns,id(T[0][0]),WALKI,warsawDay,DZIS),[{dzien:"2026-12-21",wygrana:false,wynik:null}]);
 assert.throws(()=>L.planPowiazania(n,{rev:n.rev,sezon:"57",gang:id("Polo"),nazwa:"13",akcja:"polacz"}),/już połączona/);
 assert.throws(()=>L.planPowiazania(n,{rev:n.rev,sezon:"57",gang:id("Polo"),nazwa:"Polo",akcja:"odlacz"}),/obecna nazwa/);
 assert.throws(()=>L.planPowiazania(l,{rev:l.rev,sezon:"57",gang:L.naszId(s),nazwa:"13",akcja:"polacz"}),/nasz gang/);
 assert.equal(L.znajdzGang(L.aktywnySezon(L.planPowiazania(n,{rev:n.rev,sezon:"57",gang:id(T[0][0]),nazwa:"13",akcja:"odlacz"})),"13"),null);
 assert.deepEqual(L.historiaZ(s,id("GoodJob"),WALKI,warsawDay,"2026-12-30"),[{dzien:DZIS,wygrana:true,wynik:[15,2]}],"one battle, not two");
});
test("LIGA next battle and the form suggestion follow the schedule and saved battles",()=>{
 const s=L.aktywnySezon(pelna()),nazwa=m=>m&&s.gangi[m.rywal].nazwa,next=(w,t)=>nazwa(L.nastepnaWalka(s,w,warsawDay,Date.parse(t))),form=(w,t,g)=>L.sugestiaWalki(s,w,warsawDay,Date.parse(t),g);
 assert.equal(next(WALKI,"2026-12-29T22:30:00Z"),"Trudnee Sprawy");
 assert.equal(next(WALKI,"2026-12-30T09:00:00Z"),"Trudnee Sprawy");
 const po=[...WALKI,walka("Trudnee Sprawy - Walka 30","2026-12-30T21:00:00Z",true)];
 assert.equal(next(po,"2026-12-30T21:30:00Z"),"Два ствола");
 assert.equal(next(WALKI,"2027-01-03T10:00:00Z"),null);
 assert.equal(form(WALKI,"2026-12-29T22:30:00Z","23:30"),null,"GoodJob is already saved");
 assert.equal(form(WALKI,"2026-12-30T08:00:00Z","09:00"),null,"the battle has not started");
 const f=form(WALKI,"2026-12-30T20:00:00Z","21:00");assert.deepEqual([nazwa(f),f.numer],["Trudnee Sprawy",30]);
 assert.equal(nazwa(form(WALKI,"2026-12-30T23:30:00Z","00:30")),"Trudnee Sprawy","after midnight yesterday still waits");
 assert.equal(form(po,"2026-12-30T21:30:00Z","22:30"),null);
 assert.equal(L.nastepnyNumer([]),1);assert.equal(L.nastepnyNumer([{nazwa:"sparing"}]),2);
 assert.equal(L.nazwaWalkiZLigi("Polo",31),"Polo - Walka 31");
});
test("LIGA a corrected name stays, screenshots and old battles still find the gang",()=>{
 const l=pelna(),id=L.znajdzGang(L.aktywnySezon(l),"P⭕rnZoo"),zmien=(x,nazwa,gang=id)=>L.planPowiazania(x,{rev:x.rev,sezon:"57",gang,nazwa,akcja:"zmien"});
 const n=zmien(l,"  Zoo  Portugalia "),s=L.aktywnySezon(n);
 assert.equal(s.gangi[id].nazwa,"Zoo Portugalia");assert.deepEqual(s.gangi[id].dawne,[]);assert.equal(L.znajdzGang(s,"P⭕rnZoo"),id);
 const d=L.przygotujImport(n,[ranking()],"2026-12-30");assert.ok(d.ranking.every(w=>w.id),"the next screenshot asks nothing");
 assert.equal(L.aktywnySezon(L.planImport(n,d,2)).gangi[id].nazwa,"Zoo Portugalia","and does not bring the old spelling back");
 assert.throws(()=>zmien(l,"Polo"),/inny gang/);assert.throws(()=>zmien(l,"   "),/Podaj nazwę/);assert.throws(()=>zmien(l,"X","brak"),/Nieznany gang/);
 assert.equal(L.aktywnySezon(zmien(l,"FAMILY",L.naszId(L.aktywnySezon(l)))).gangi[L.naszId(L.aktywnySezon(l))].nazwa,"FAMILY");
 // Corrected already in the first review.
 const p=importuj(pusta,[ranking()],DZIS,d=>{d.ranking[3].nazwa="Zoo Portugalia";return d;}).liga;
 assert.ok(L.przygotujImport(p,[ranking()],"2026-12-30").ranking.every(w=>w.id));
});
test("LIGA tournament opponents are remembered, reversible and never counted as league battles",()=>{
 const l=pelna(),w=[...WALKI,walka("Turniejowi - Walka 27","2026-12-27T20:00:00Z",true)],s=L.aktywnySezon(l),akcja=(x,akcja,nazwa,gang)=>L.planPowiazania(x,{rev:x.rev,sezon:"57",akcja,nazwa,gang});
 assert.ok(L.niepowiazaneNazwy(s,w,warsawDay).some(o=>o.nazwa==="Turniejowi"));
 const n=akcja(l,"turniej","Turniejowi"),ns=L.aktywnySezon(n);
 assert.ok(!L.niepowiazaneNazwy(ns,w,warsawDay).some(o=>o.nazwa==="Turniejowi"));assert.equal(L.zTurnieju(ns,{nazwa:"TURNIEJOWI - Walka 31"}),"nazwa");assert.equal(L.zTurnieju(ns,{nazwa:"Polo - Walka 3"}),null);assert.equal(L.zTurnieju(s,{nazwa:"Turniejowi - Walka 27"}),null);
 assert.equal(L.nastepnyNumer(w),30);
 assert.equal(L.sugestiaWalki(ns,[...w,walka("Turniejowi - Walka 30","2026-12-30T12:00:00Z",true)],warsawDay,Date.parse("2026-12-30T20:00:00Z"),"21:00").numer,31,"the league battle of that day still waits");
 assert.equal(L.aktywnySezon(akcja(n,"turniej","Turniejowi")).turniej.length,1);
 assert.deepEqual(L.aktywnySezon(akcja(n,"cofnij_turniej","Turniejowi")).turniej,[]);
 assert.throws(()=>akcja(l,"turniej","Polo"),/w naszej lidze/);
 assert.deepEqual(L.aktywnySezon(akcja(n,"polacz","Turniejowi","g1")).turniej,[],"moved from the tournament to the league");
});
test("LIGA a league gang met in a tournament: only that battle leaves the league, by ID and reversibly",()=>{
 const l=pelna(),s=L.aktywnySezon(l),ts=L.znajdzGang(s,"Trudnee Sprawy"),t=Date.parse("2026-12-30T20:00:00Z");
 const liga14=WALKI[0],puchar=walka("Trudnee Sprawy - Walka 30","2026-12-30T12:00:00Z",false),w=[...WALKI,puchar];
 const akcja=(x,akcja,walka)=>L.planPowiazania(x,{rev:x.rev,sezon:"57",akcja,walka});
 assert.equal(L.sugestiaWalki(s,w,warsawDay,t,"21:00"),null,"unmarked it looks like today's league battle");
 const n=akcja(l,"turniej_walka",puchar.id),ns=L.aktywnySezon(n);
 assert.equal(L.zTurnieju(ns,puchar),"walka");assert.equal(L.zTurnieju(ns,liga14),null,"the earlier league battle is untouched");
 const f=L.sugestiaWalki(ns,w,warsawDay,t,"21:00");assert.deepEqual([f.rywal,f.numer],[ts,31]);
 assert.equal(L.nastepnaWalka(ns,w,warsawDay,t).rywal,ts);
 assert.deepEqual(L.historiaZ(ns,ts,w,warsawDay,"2026-12-31"),[{dzien:"2026-12-15",wygrana:true,wynik:null}],"cup defeat is not league history");
 assert.ok(!L.niepowiazaneNazwy(ns,w,warsawDay).some(o=>/Trudnee/.test(o.nazwa)));
 assert.equal(L.aktywnySezon(akcja(n,"turniej_walka",puchar.id)).turniejWalki.length,1);
 const back=L.aktywnySezon(akcja(n,"liga_walka",puchar.id));assert.deepEqual(back.turniejWalki,[]);assert.equal(L.historiaZ(back,ts,w,warsawDay,"2026-12-31").length,2);
 for(const zla of [undefined,"",{},"x".repeat(201)])assert.throws(()=>akcja(l,"turniej_walka",zla),/Nieznana walka/);
 // A name remembered from tournaments never overrides a gang that is in the league.
 const oba={...ns,turniejWalki:[],turniej:[{k:"trudneesprawy",nazwa:"Trudnee Sprawy"}]};assert.equal(L.zTurnieju(oba,liga14),null);
});
test("LIGA season summary counts only what the data proves",()=>{
 const l=pelna(),p=(x=l,d="2026-12-30",w=WALKI,k="57")=>L.podsumowanieSezonu(x,k,w,warsawDay,d),a=p();
 assert.deepEqual([a.my.poz,a.ile,a.rundy,a.wygrane,a.porazki,a.dzielnice,a.zakonczony],[5,16,26,19,7,[324,442],false]);
 assert.deepEqual([a.najlepsza.nazwa,a.najlepsza.wynik,a.najgorsza,a.znane],["GoodJob",[15,2],null,1]);assert.equal(a.turnieje,null);assert.equal(a.miejsca,null);
 // Finished on the day after, or on the last day once its battle has a result.
 const k=JSON.parse(JSON.stringify(l)),s=k.sezony[57];s.koniec="2027-01-02";
 assert.equal(p(k,"2027-01-02").zakonczony,false);const po=p(k,"2027-01-03");assert.deepEqual([po.zakonczony,po.niepelny],[true,true],"an old table is not called final");
 s.tabele["2027-01-02"]={ts:2,w:Object.fromEntries(Object.entries(s.tabele[DZIS].w).map(([id,[a,b,c]])=>[id,[a===5?4:a===4?5:a,b,c]]))};assert.equal(p(k,"2027-01-02").zakonczony,false);
 s.mecze["2027-01-02"].wynik=[0,17];const f=p(k,"2027-01-02");assert.deepEqual([f.zakonczony,f.niepelny,f.my.poz,f.najgorsza.wynik,f.miejsca],[true,false,4,[0,17],{pierwsze:5,najwyzsze:4,najnizsze:5}]);
 // Incomplete or inconsistent table: no invented balance.
 const luka=importuj(pusta,[ranking(T,2)]).liga;assert.deepEqual([p(luka).rundy,p(luka).porazki,p(luka).dzielnice],[null,null,null]);
 const krzywa=T.map(r=>[...r]);krzywa[15]=["koszmarnesprawy",1,33];assert.equal(p(importuj(pusta,[ranking(krzywa)]).liga).rundy,null);
 // Tournaments apart; an older season stays available and ignores later battles.
 const t=L.planPowiazania(l,{rev:l.rev,sezon:"57",akcja:"turniej_walka",walka:"Tebo Team - Walka 20"});assert.deepEqual(p(t).turnieje,{ile:1,wygrane:0});
 const dwa=importuj(t,[{...ranking(),sezon:58}],"2027-01-05").liga,pozna=walka("Tebo Team - Walka 20","2027-01-20T20:00:00Z",true);
 assert.deepEqual(L.sezonyLigi(dwa),["58","57"]);const stary=p(dwa,"2027-01-21",[...WALKI,pozna]);assert.deepEqual([stary.zakonczony,stary.turnieje],[true,{ile:1,wygrane:0}]);
 assert.equal(L.podsumowanieSezonu(L.czytajLige(null),"57",[],warsawDay,DZIS),null);
 // Equal margins prefer the stronger opponent.
 const r=JSON.parse(JSON.stringify(l));r.sezony[57].mecze={"2026-12-10":{rywal:L.znajdzGang(L.aktywnySezon(l),"Polo"),wynik:[17,0]},"2026-12-11":{rywal:L.znajdzGang(L.aktywnySezon(l),"Spa®tans"),wynik:[17,0]}};assert.equal(p(r).najlepsza.nazwa,"Spa®tans");
 const e=new Set();for(let poz=1;poz<=16;poz++)for(let n=57;n<61;n++)for(const zakonczony of [true,false])e.add(epitafium({numer:n,ile:16,zakonczony,my:{poz}}));
 assert.equal(e.size,14);for(const x of e)assert.doesNotMatch(x,/undefined|null|NaN/);
});
test("GANGUS uses only known facts, readable Polish and no empty values",()=>{
 const s=L.aktywnySezon(pelna()),x=L.sytuacja(s),teksty=new Set();
 for(let i=0;i<40;i++)for(const [dzien,m] of Object.entries(s.mecze)){
  const rywal=x.tabela.find(g=>g.id===m.rywal);
  for(const historia of [[],[{wygrana:true}],[{wygrana:false}],[{wygrana:null}]])for(const wynik of [null,[17,0],[0,17],[15,2],[9,8],[6,11],[16,1]])
   for(const l of gangusRadzi({sytuacja:x,mecz:{...m,dzien},rywal,historia,ostatni:wynik?{wynik}:null,ostatniRywal:"GoodJob",dzis:"2026-12-"+String(1+i%30).padStart(2,"0"),koniec:[null,"2026-12-10","2026-12-30","2027-01-02"][i%4]}))teksty.add(l.tekst);
 }
 assert.ok(teksty.size>35);
 for(const t of teksty)assert.doesNotMatch(t,/undefined|null|NaN|\s\s|\b1 korony|\b[234] koron\b/,t);
 assert.equal(L.koniecZOdliczania("3d 14g",TERAZ,warsawDay),"2027-01-02");assert.equal(L.koniecZOdliczania("9g",TERAZ,warsawDay),"2026-12-30");assert.equal(L.koniecZOdliczania(null,TERAZ,warsawDay),null);
 const koniec=dzis=>gangusRadzi({sytuacja:x,dzis,koniec:"2027-01-02"}).some(l=>l.id==="koniec");assert.deepEqual(["2026-12-20","2026-12-30","2027-01-02","2027-01-03"].map(koniec),[false,true,true,false]);
 assert.equal(gangusRadzi({sytuacja:null,mecz:null,rywal:null,dzis:DZIS})[0].id,"pusto");
 const a=gangusRadzi({sytuacja:x,mecz:null,rywal:null,dzis:DZIS});assert.deepEqual(a,gangusRadzi({sytuacja:x,mecz:null,rywal:null,dzis:DZIS}),"stable for the whole day");
 assert.deepEqual([1,2,5,12,22,25].map(L.korony),["1 korona","2 korony","5 koron","12 koron","22 korony","25 koron"]);
});
