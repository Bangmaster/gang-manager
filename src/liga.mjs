// LIGA 1.0: pure league model. No Firestore, network, clock or UI access.
// One document holds every season: gangs with stable IDs, one table per day and our battles.
import {shiftDay} from "./calendarEvents.mjs";
import {naglowekWalki} from "./walkiPresentation.js";
import {dzienOk,tekst,odmiana,dataPl,kluczGangu,podobienstwo} from "./ligaNazwy.mjs";
import {przygotujZwiady,dodajZwiady,usunZwiad,zmienNick} from "./ligaZwiad.mjs";
import {dziedzicz,starszeSezony,zHistoria} from "./ligaHistoria.mjs";
export {dzienOk,odmiana,dataPl,kluczGangu,podobienstwo};

export const LIGA_WERSJA=1;
export const DZIELNICE=17; // observed number of districts in a battle, used for warnings only
const MAX_BAJTOW=700*1024;
const obiekt=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const liczba=v=>typeof v==="number"?(Number.isSafeInteger(v)&&v>=0?v:null):typeof v==="string"&&/^\d{1,6}$/.test(v.trim())?Number(v):null;
const godzinaOk=v=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export function czytajLige(data){
 if(data==null)return {v:LIGA_WERSJA,rev:0,aktywny:null,sezony:{}};
 if(!obiekt(data)||data.v!==LIGA_WERSJA||!Number.isSafeInteger(data.rev)||!obiekt(data.sezony)||(data.aktywny!==null&&!obiekt(data.sezony[data.aktywny])))throw Error("Dane ligi mają nieznany format. Odśwież aplikację.");
 return data;
}
export const aktywnySezon=liga=>liga?.aktywny?liga.sezony[liga.aktywny]:null;
const pustySezon=numer=>({numer,nazwa:"",dywizja:null,licznik:0,gangi:{},tabele:{},mecze:{}});
export const naszId=s=>Object.keys(s?.gangi||{}).find(id=>s.gangi[id].nasz)||null;
export function znajdzGang(s,nazwa){
 const k=kluczGangu(nazwa);if(!k||!s)return null;
 const ids=Object.keys(s.gangi).filter(id=>s.gangi[id].klucze.includes(k));
 return ids.length===1?ids[0]:null;
}
export function tabelaDnia(s,dzien){
 const t=s?.tabele?.[dzien];if(!t)return null;
 return Object.entries(t.w).filter(([id])=>s.gangi[id]).map(([id,[poz,kor,pkt]])=>({id,nazwa:s.gangi[id].nazwa,nasz:!!s.gangi[id].nasz,poz,kor,pkt})).sort((a,b)=>a.poz-b.poz);
}
export const dniTabel=s=>Object.keys(s?.tabele||{}).sort();
export const ostatniDzien=s=>dniTabel(s).at(-1)||null;
export const ostatniaTabela=s=>tabelaDnia(s,ostatniDzien(s));

// ---------- reading screenshots ----------
export function dzienZEtykiety(etykieta,dzis){
 const e=String(etykieta??"").trim().toLowerCase();
 const d=e==="dzisiaj"||e==="dziś"?dzis:e==="jutro"?shiftDay(dzis,1):e==="wczoraj"?shiftDay(dzis,-1):null;
 if(d)return d;
 const m=e.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
 const v=m?m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0"):null;
 return dzienOk(v)?v:null;
}
export function scalRanking(ekrany){
 const wiersze=new Map(),uwagi=[];
 for(const e of ekrany)for(const g of Array.isArray(e?.gangi)?e.gangi:[]){
  const w={poz:liczba(g?.pozycja),nazwa:tekst(g?.nazwa),ocr:tekst(g?.nazwa),kor:liczba(g?.korony),pkt:liczba(g?.punkty),nasz:g?.nasz===true};
  if(!w.nazwa&&w.poz===null)continue;
  const klucz=w.poz??"?"+wiersze.size,stary=wiersze.get(klucz);
  if(!stary){wiersze.set(klucz,w);continue;}
  // Overlapping screenshots: the same place twice is fine, different numbers need a look.
  const lacz=(a,b)=>a===null?b:a;
  if((w.kor!==null&&stary.kor!==null&&w.kor!==stary.kor)||(w.pkt!==null&&stary.pkt!==null&&w.pkt!==stary.pkt))uwagi.push("Miejsce #"+w.poz+" ma różne liczby na dwóch screenach. Sprawdź je.");
  wiersze.set(klucz,{...stary,nazwa:stary.nazwa||w.nazwa,kor:lacz(stary.kor,w.kor),pkt:lacz(stary.pkt,w.pkt),nasz:stary.nasz||w.nasz});
 }
 return {wiersze:[...wiersze.values()].sort((a,b)=>(a.poz??999)-(b.poz??999)),uwagi};
}
// Exact known name joins by itself. Everything else is only a suggestion for the administrator.
export function dopasujWiersze(s,wiersze){
 const znane=Object.keys(s?.gangi||{});
 if(!znane.length)return wiersze.map((w,i)=>({...w,id:"nowy:"+i,propozycja:null,powod:null}));
 const poprzednia=new Map((ostatniaTabela(s)||[]).map(g=>[g.id,g]));
 const out=wiersze.map(w=>({...w,id:znajdzGang(s,w.nazwa),propozycja:null,powod:null}));
 for(const w of out)if(w.id&&out.filter(x=>x.id===w.id).length>1)w.dubel=true;
 const zajete=new Set(out.map(w=>w.id).filter(Boolean)),wolne=znane.filter(id=>!zajete.has(id));
 const bez=out.filter(w=>!w.id);
 for(const w of bez){
  const moze=wolne.filter(id=>{const p=poprzednia.get(id);return !p||w.kor===null||w.pkt===null||(p.kor<=w.kor&&p.pkt<=w.pkt);});
  const oceny=moze.map(id=>[id,Math.max(...s.gangi[id].klucze.map(k=>podobienstwo(k,w.nazwa)))]).sort((a,b)=>b[1]-a[1]);
  if(oceny.length&&oceny[0][1]>=0.6&&(oceny.length===1||oceny[0][1]-oceny[1][1]>=0.15)){w.propozycja=oceny[0][0];w.powod="podobna";}
  else if(bez.length===1&&wolne.length===1&&moze.length===1){w.propozycja=moze[0];w.powod="brakujacy";}
 }
 // One gang cannot be suggested twice.
 for(const w of bez)if(w.propozycja&&bez.some(x=>x!==w&&x.propozycja===w.propozycja)){for(const x of bez)if(x!==w&&x.propozycja===w.propozycja)x.propozycja=x.powod=null;w.propozycja=w.powod=null;}
 return out;
}
export function kontrolaTabeli(wiersze,s,dzien){
 const blokady=[],uwagi=[];
 if(!wiersze.length)return {blokady:["Nie odczytano żadnego gangu."],uwagi};
 const opis=w=>w.poz===null?"„"+(w.nazwa||"?")+"”":"#"+w.poz+" "+(w.nazwa||"?");
 for(const w of wiersze){
  if(w.poz===null||w.poz<1||w.kor===null||w.pkt===null||!w.nazwa)blokady.push("Uzupełnij dane: "+opis(w)+".");
  else if(!w.id)blokady.push("Potwierdź, który to gang: "+opis(w)+".");
 }
 const pow=a=>a.filter((v,i)=>v!=null&&a.indexOf(v)!==i);
 for(const p of new Set(pow(wiersze.map(w=>w.poz))))blokady.push("Dwa gangi mają miejsce #"+p+".");
 for(const id of new Set(pow(wiersze.map(w=>w.id))))blokady.push("Dwa wiersze wskazują ten sam gang: "+(s?.gangi?.[id]?.nazwa||wiersze.find(w=>w.id===id).nazwa)+".");
 const nasze=wiersze.filter(w=>s?.gangi?.[w.id]?.nasz||(!naszId(s)&&w.nasz)).length;
 if(nasze!==1)blokady.push(nasze?"Zaznaczono więcej niż jeden nasz gang.":"Brakuje naszego gangu. Dodaj screen z FAMILY albo zaznacz go na liście.");
 if(blokady.length)return {blokady,uwagi};
 const max=Math.max(...wiersze.map(w=>w.poz)),brak=Array.from({length:max},(_,i)=>i+1).filter(p=>!wiersze.some(w=>w.poz===p));
 if(brak.length)uwagi.push("Brakuje miejsc: "+brak.map(p=>"#"+p).join(", ")+".");
 for(let i=1;i<wiersze.length;i++)if(wiersze[i].kor>wiersze[i-1].kor)uwagi.push(opis(wiersze[i])+" ma więcej koron niż miejsce wyżej.");
 // A won battle needs at least 9 of 17 districts.
 for(const w of wiersze)if(w.pkt<w.kor*Math.ceil(DZIELNICE/2))uwagi.push(opis(w)+": za mało punktów na "+w.kor+" "+odmiana(w.kor,"koronę","korony","koron")+".");
 const wczesniej=dniTabel(s).filter(d=>d<dzien).at(-1);
 if(wczesniej){const p=new Map(tabelaDnia(s,wczesniej).map(g=>[g.id,g]));for(const w of wiersze){const o=p.get(w.id);if(o&&(w.kor<o.kor||w.pkt<o.pkt))uwagi.push(opis(w)+" ma mniej koron lub punktów niż "+dataPl(wczesniej)+".");}}
 return {blokady,uwagi};
}
// Our battle on one schedule screenshot. A hidden row can be worked out only when every other gang is visible.
export function odczytajMecz(ekran,gangi,dzis){
 const dzien=dzienZEtykiety(ekran?.dzien,dzis);
 if(!dzien)return {blad:"Nie rozpoznano dnia na screenie BITWY."};
 const nasz=gangi.find(g=>g.nasz);if(!nasz)return {blad:"Najpierw wgraj RANKING, żeby apka znała gangi."};
 const szukaj=nazwa=>{const k=kluczGangu(nazwa);if(!k)return null;const m=gangi.filter(g=>g.klucze.includes(k));return m.length===1?m[0]:null;};
 const zgadnij=(nazwa,wsrod)=>{const o=wsrod.map(g=>[g,Math.max(...g.klucze.map(k=>podobienstwo(k,nazwa)))]).sort((a,b)=>b[1]-a[1]);return o.length&&o[0][1]>=0.6&&(o.length===1||o[0][1]-o[1][1]>=0.15)?o[0][0]:null;};
 const walki=(Array.isArray(ekran?.walki)?ekran.walki:[]).filter(obiekt);
 const pelne=walki.filter(w=>w.ucieta!==true&&tekst(w.lewy)&&tekst(w.prawy));
 const wynikZ=v=>{const m=String(v??"").match(/^\s*(\d{1,2})\s*[-–:]\s*(\d{1,2})\s*$/);return m&&!godzinaOk(String(v).trim())?[Number(m[1]),Number(m[2])]:null;};
 const godzZ=v=>godzinaOk(String(v??"").trim())?String(v).trim():null;
 const godziny=[...new Set(walki.map(w=>godzZ(w.srodek)).filter(Boolean))];
 const nasza=pelne.filter(w=>szukaj(w.lewy)===nasz||szukaj(w.prawy)===nasz);
 const kandydat=nasza.length===1?nasza[0]:nasza.length?null:pelne.filter(w=>w.nasza===true).length===1?pelne.find(w=>w.nasza===true):null;
 if(kandydat){
  let prawa=szukaj(kandydat.prawy)===nasz;
  if(!prawa&&szukaj(kandydat.lewy)!==nasz)prawa=podobienstwo(kandydat.prawy,nasz.nazwa)>podobienstwo(kandydat.lewy,nasz.nazwa);
  const nazwa=tekst(prawa?kandydat.lewy:kandydat.prawy),pewny=szukaj(nazwa);
  const rywal=pewny&&pewny!==nasz?pewny:zgadnij(nazwa,gangi.filter(g=>g!==nasz)),w=wynikZ(kandydat.srodek);
  return {dzien,godz:godzZ(kandydat.srodek)||(godziny.length===1?godziny[0]:null),nazwa,rywal:rywal?.id||null,zrodlo:pewny&&pewny!==nasz?"nazwa":rywal?"podobna":null,wynik:w?(prawa?[w[1],w[0]]:w):null};
 }
 const widoczne=new Set();let czyste=true;
 for(const w of pelne)for(const n of [w.lewy,w.prawy]){const g=szukaj(n)||zgadnij(n,gangi.filter(x=>x!==nasz));if(!g||widoczne.has(g))czyste=false;else widoczne.add(g);}
 const reszta=gangi.filter(g=>g!==nasz&&!widoczne.has(g));
 if(czyste&&!nasza.length&&gangi.length%2===0&&reszta.length===1)return {dzien,godz:godziny.length===1?godziny[0]:null,nazwa:reszta[0].nazwa,rywal:reszta[0].id,zrodlo:"eliminacja",wynik:null};
 return {dzien,blad:dataPl(dzien)+": nasza walka jest ucięta. Przewiń listę w grze i dodaj jeszcze jeden screen."};
}
export function scalMecze(odczyty){
 const m=new Map(),waga={nazwa:3,podobna:2,eliminacja:2};
 for(const o of odczyty.filter(x=>!x.blad)){const s=m.get(o.dzien);if(!s||(waga[o.zrodlo]||1)>(waga[s.zrodlo]||1))m.set(o.dzien,{...o,wynik:o.wynik||s?.wynik||null});else if(!s.wynik&&o.wynik)m.set(o.dzien,{...s,wynik:o.wynik});}
 return {mecze:[...m.values()].sort((a,b)=>a.dzien<b.dzien?-1:1),bledy:odczyty.filter(x=>x.blad&&!m.has(x.dzien)).map(x=>x.blad)};
}
// Gangs visible to the schedule reader: known ones plus those just read from the ranking.
export function gangiDoTerminarza(s,wiersze=[]){
 const out=new Map(Object.entries(s?.gangi||{}).map(([id,g])=>[id,{id,nazwa:g.nazwa,nasz:!!g.nasz,klucze:[...g.klucze]}]));
 for(const w of wiersze){
  const id=w.id||w.propozycja;if(!id||!w.nazwa)continue;
  const g=out.get(id);if(g){const k=kluczGangu(w.nazwa);if(!g.klucze.includes(k))g.klucze.push(k);}
  else out.set(id,{id,nazwa:w.nazwa,nasz:!naszId(s)&&w.nasz,klucze:[kluczGangu(w.nazwa)]});
 }
 // Only gangs of the current table take part, a leftover entry must not break the elimination.
 const wTabeli=wiersze.length?new Set(wiersze.map(w=>w.id||w.propozycja).filter(Boolean)):new Set((ostatniaTabela(s)||[]).map(g=>g.id));
 return [...out.values()].filter(g=>wTabeli.has(g.id));
}
// "3d 14g" printed by the game, counted from the moment of the import.
export function koniecZOdliczania(v,teraz,naDzien){
 const d=String(v??"").match(/(\d{1,3})\s*d/i),g=String(v??"").match(/(\d{1,2})\s*[gh]/i);
 if(!d&&!g)return null;
 return naDzien(teraz+(Number(d?.[1]||0)*24+Number(g?.[1]||0))*3600000);
}
// "domyslny" is used when no screenshot shows the season number; after a season is closed nothing is assumed.
export function przygotujImport(liga,ekrany,dzis,koniec=null,domyslny=liga.aktywny){
 const poprawne=ekrany.filter(obiekt),bledy=[];
 const numery=[...new Set(poprawne.map(e=>liczba(e.sezon)).filter(Boolean))];
 if(numery.length>1)bledy.push("Screeny są z różnych sezonów: "+numery.join(", ")+". Wgraj każdy sezon osobno.");
 const numer=numery.length===1?numery[0]:numery.length?null:liczba(domyslny);
 const s=numer?liga.sezony[String(numer)]||null:null;
 const {wiersze,uwagi}=scalRanking(poprawne.filter(e=>e.typ==="ranking"));
 if(wiersze.length&&!naszId(s)){
  const f=wiersze.filter(w=>kluczGangu(w.nazwa).includes("family"));
  for(const w of wiersze)w.nasz=f.length===1?w===f[0]:w.nasz;
 }
 const ranking=dopasujWiersze(s,wiersze),gangi=gangiDoTerminarza(s,ranking);
 const odczyty=poprawne.filter(e=>e.typ==="bitwy").map(e=>odczytajMecz(e,gangi,dzis));
 const {mecze,bledy:zle}=scalMecze(odczyty);
 // Damage lists: the known schedule tells on which day we met this gang.
 const terminy=[...Object.entries(s?.mecze||{}).map(([dzien,m])=>({dzien,rywal:m.rywal})),...mecze];
 const {zwiady,bledy:bezZwiadu}=przygotujZwiady(poprawne.filter(e=>e.typ==="obrazenia"),gangi,terminy,dzis);
 const pierwszy=k=>poprawne.map(e=>e[k]).find(v=>v!=null&&v!=="");
 return {rev:liga.rev,numer,nazwa:tekst(pierwszy("nazwaSezonu"),60),dywizja:liczba(pierwszy("dywizja")),dzien:dzis,koniec,ranking,mecze,zwiady,bledy:[...bledy,...zle,...bezZwiadu],uwagi};
}

// ---------- writing ----------
const kopia=v=>JSON.parse(JSON.stringify(v));
function zapisz(liga,nowa){
 nowa.rev=liga.rev+1;
 if(new TextEncoder().encode(JSON.stringify(nowa)).length>MAX_BAJTOW)throw Error("Archiwum ligi jest pełne. Nic nie zapisano.");
 return nowa;
}
function sprawdzRev(liga,request){if(request?.rev!==liga.rev)throw Error("Ktoś zmienił Ligę w międzyczasie. Wgraj screeny jeszcze raz.");}
export function planImport(stara,request,ts){
 const liga=czytajLige(stara);sprawdzRev(liga,request);
 const numer=liczba(request.numer);if(!numer||numer>9999)throw Error("Podaj numer sezonu.");
 if(!Number.isSafeInteger(ts))throw Error("Nieprawidłowy czas zapisu.");
 const nowa=kopia(liga),klucz=String(numer),pierwszy=!nowa.sezony[klucz],s=nowa.sezony[klucz]=nowa.sezony[klucz]||pustySezon(numer);
 if(tekst(request.nazwa,60))s.nazwa=tekst(request.nazwa,60);
 if(liczba(request.dywizja))s.dywizja=liczba(request.dywizja);
 if(dzienOk(request.koniec))s.koniec=request.koniec;
 const ranking=Array.isArray(request.ranking)?request.ranking:[],mecze=Array.isArray(request.mecze)?request.mecze:[],zwiady=Array.isArray(request.zwiady)?request.zwiady:[],mapa={};
 if(!ranking.length&&!mecze.length&&!zwiady.length)throw Error("Nie ma czego zapisać.");
 if(ranking.length){
  if(!dzienOk(request.dzien))throw Error("Podaj poprawną datę rankingu.");
  if(ranking.length>60)throw Error("Za dużo gangów w tabeli.");
  const {blokady}=kontrolaTabeli(ranking,liga.sezony[klucz]||null,request.dzien);if(blokady.length)throw Error(blokady[0]);
  const w={},zajete=new Set([...ranking.flatMap(r=>[kluczGangu(r.nazwa),kluczGangu(r.ocr)]),...Object.values(s.gangi).flatMap(g=>g.klucze)]);
  for(const r of ranking){
   let id=r.id;const nazwa=tekst(r.nazwa),k=kluczGangu(nazwa);
   if(Object.keys(s.gangi).some(x=>x!==id&&s.gangi[x].klucze.includes(k)))throw Error("Nazwa „"+nazwa+"” należy już do innego gangu.");
   if(String(id).startsWith("nowy:")){
    id="g"+(++s.licznik);mapa[r.id]=id;
    const my=!naszId(s)&&r.nasz,stary=dziedzicz(liga,klucz,nazwa,my,zajete);
    s.gangi[id]={nazwa:stary?.nazwa&&tekst(r.ocr)===nazwa?stary.nazwa:nazwa,klucze:[k,...(stary?.klucze||[])],dawne:[],...(my?{nasz:true}:{})};
    for(const v of s.gangi[id].klucze)zajete.add(v);
   }else{
    const g=s.gangi[id];if(!g)throw Error("Nieznany gang w tabeli.");
    if(!g.klucze.includes(k)){
     // A similar name is another reading of the same nick; a different one is a renamed gang.
     if(Math.max(...g.klucze.map(x=>podobienstwo(x,k)))<0.6){g.dawne=[...g.dawne.filter(d=>d!==g.nazwa),g.nazwa].slice(-5);g.nazwa=nazwa;}
     g.klucze=[...g.klucze,k];
    }
   }
   // The raw reading joins too, so a name corrected by hand is not asked about again.
   const surowy=tekst(r.ocr)?kluczGangu(r.ocr):null;
   if(surowy&&!Object.values(s.gangi).some(x=>x.klucze.includes(surowy)))s.gangi[id].klucze=[...s.gangi[id].klucze,surowy];
   w[id]=[r.poz,r.kor,r.pkt];
  }
  s.tabele[request.dzien]={ts,w};
  // Gangs met only in tournaments stay known in the next season, unless they joined our league.
  const turniej=pierwszy?nowa.sezony[starszeSezony(liga,klucz)[0]]?.turniej?.filter(t=>!Object.values(s.gangi).some(g=>g.klucze.includes(t.k))):null;
  if(turniej?.length)s.turniej=kopia(turniej);
 }
 for(const m of mecze){
  const rywal=mapa[m.rywal]||m.rywal;
  if(!dzienOk(m.dzien)||!s.gangi[rywal]||s.gangi[rywal].nasz)throw Error("Wybierz rywala na "+(dzienOk(m.dzien)?dataPl(m.dzien):"wskazany dzień")+".");
  if(m.godz!=null&&!godzinaOk(m.godz))throw Error("Nieprawidłowa godzina walki.");
  const wynik=Array.isArray(m.wynik)&&m.wynik.length===2&&m.wynik.every(v=>Number.isSafeInteger(v)&&v>=0&&v<=99)?[...m.wynik]:null;
  const stary=s.mecze[m.dzien],ten=stary?.rywal===rywal?stary:null,k=tekst(m.nazwa)?kluczGangu(m.nazwa):null;
  // Remember the confirmed spelling, unless it already belongs to another gang.
  if(k&&!Object.values(s.gangi).some(g=>g.klucze.includes(k)))s.gangi[rywal].klucze.push(k);
  s.mecze[m.dzien]={rywal,godz:m.godz??ten?.godz??null,wynik:wynik||ten?.wynik||null};
 }
 if(!Object.keys(s.tabele).length)throw Error("Najpierw wgraj RANKING tego sezonu.");
 dodajZwiady(s,zwiady,mapa,ts,zHistoria(nowa,klucz));
 if(!nowa.aktywny||numer>=Number(nowa.aktywny))nowa.aktywny=klucz;
 return zapisz(liga,nowa);
}
export function planPowiazania(stara,request){
 const liga=czytajLige(stara);sprawdzRev(liga,request);
 const nowa=kopia(liga),s=nowa.sezony[request.sezon],k=kluczGangu(request.nazwa);
 if(!s)throw Error("Nieznany sezon.");
 // One battle marked by its ID: works also when a gang from our league comes up in a tournament.
 if(request.akcja==="turniej_walka"||request.akcja==="liga_walka"){
  const id=request.walka;if((typeof id!=="string"&&typeof id!=="number")||!String(id)||String(id).length>200)throw Error("Nieznana walka.");
  s.turniejWalki=[...(s.turniejWalki||[]).filter(v=>v!==String(id)),...(request.akcja==="turniej_walka"?[String(id)]:[])];
  return zapisz(liga,nowa);
 }
 if(request.akcja==="nick"){zmienNick(s,request,zHistoria(liga,request.sezon));return zapisz(liga,nowa);}
 // "Not the gang we knew": switches the earlier seasons off for this gang, reversible.
 if(request.akcja==="nowy_gang"||request.akcja==="znany_gang"){
  const g=s.gangi[request.gang];if(!g||g.nasz)throw Error("Nieznany gang.");
  s.nowi=[...(s.nowi||[]).filter(id=>id!==request.gang),...(request.akcja==="nowy_gang"?[request.gang]:[])];
  return zapisz(liga,nowa);
 }
 if(request.akcja==="usun_zwiad"){usunZwiad(s,request);return zapisz(liga,nowa);}
 if(!k)throw Error("Podaj nazwę gangu.");
 // Tournament opponents play outside the league: remembered only so nobody is asked about them again.
 if(request.akcja==="turniej"||request.akcja==="cofnij_turniej"){
  if(request.akcja==="turniej"&&Object.values(s.gangi).some(x=>x.klucze.includes(k)))throw Error("Ten gang gra w naszej lidze.");
  s.turniej=[...(s.turniej||[]).filter(t=>t.k!==k),...(request.akcja==="turniej"?[{k,nazwa:tekst(request.nazwa)}]:[])];
  return zapisz(liga,nowa);
 }
 const g=s.gangi[request.gang];
 if(!g)throw Error("Nieznany gang.");
 if(request.akcja==="zmien"){
  const nazwa=tekst(request.nazwa);
  if(Object.entries(s.gangi).some(([id,x])=>id!==request.gang&&x.klucze.includes(k)))throw Error("Tak nazywa się już inny gang.");
  // Every earlier spelling stays, so screenshots and old battles keep finding this gang.
  g.nazwa=nazwa;if(!g.klucze.includes(k))g.klucze=[...g.klucze,k];
 }else if(request.akcja==="odlacz"){
  if(k===kluczGangu(g.nazwa))throw Error("To obecna nazwa gangu, nie można jej odłączyć.");
  if(!g.klucze.includes(k))throw Error("Ta nazwa nie jest połączona z gangiem.");
  g.klucze=g.klucze.filter(x=>x!==k);
 }else if(request.akcja==="polacz"){
  if(g.nasz)throw Error("Rywalem nie może być nasz gang.");
  if(Object.values(s.gangi).some(x=>x.klucze.includes(k)))throw Error("Ta nazwa jest już połączona z gangiem.");
  g.klucze=[...g.klucze,k];
  if(s.nowi)s.nowi=s.nowi.filter(id=>id!==request.gang);
  if(s.turniej)s.turniej=s.turniej.filter(t=>t.k!==k);
 }else throw Error("Nieznana operacja.");
 return zapisz(liga,nowa);
}

// ---------- questions asked by the views ----------
export const korony=n=>n+" "+odmiana(n,"korona","korony","koron");
export const etykietaDnia=(d,dzis)=>d===dzis?"Dzisiaj":d===shiftDay(dzis,1)?"Jutro":d===shiftDay(dzis,-1)?"Wczoraj":dataPl(d);
// Every battle gives exactly one crown, so the crowns tell how many rounds were played.
export function poczatekSezonu(s){
 const d=dniTabel(s)[0];if(!d)return null;
 const t=tabelaDnia(s,d),r=t.length>1?Math.ceil(t.reduce((a,g)=>a+g.kor,0)/(t.length/2)):0;
 return shiftDay(d,-Math.min(r,120));
}
const dzienWalki=(w,naDzien)=>{const t=typeof w?.data==="number"?w.data:Date.parse(w?.data);return Number.isFinite(t)?naDzien(t):null;};
export function walkiSezonu(s,walki,naDzien){
 const od=poczatekSezonu(s);if(!od)return [];
 return (walki||[]).map(w=>{const n=naglowekWalki(w?.nazwa);return {id:w?.id,nazwa:n.przeciwnik,numer:n.numer?Number(n.numer):null,dzien:dzienWalki(w,naDzien),wygrana:typeof w?.wygrana==="boolean"?w.wygrana:null,turniej:!!zTurnieju(s,w),gang:zTurnieju(s,w)?null:znajdzGang(s,n.przeciwnik)};}).filter(w=>w.dzien&&w.dzien>=od);
}
// "walka": marked by hand, "nazwa": opponent known from tournaments and absent from our league, otherwise null.
export function zTurnieju(s,w){
 if(!s||!w)return null;
 if(w.id!=null&&s.turniejWalki?.includes(String(w.id)))return "walka";
 const nazwa=naglowekWalki(w.nazwa).przeciwnik,k=kluczGangu(nazwa);
 return s.turniej?.some(t=>t.k===k)&&!znajdzGang(s,nazwa)?"nazwa":null;
}
// The season reset moves the battles to the archive and leaves the league alone, so the archive entry itself
// tells which season has just been closed. A reset in the middle of a season closes nothing.
export function resetSezonu(s,archiwum,naDzien){
 const dni=dniTabel(s);if(!dni.length)return null;
 const start=Math.min(...dni.map(d=>s.tabele[d].ts)),od=poczatekSezonu(s),ostatni=dni.at(-1);
 return [...(archiwum||[])].filter(a=>Number.isFinite(a?.data)).sort((a,b)=>a.data-b.data).find(a=>{
  const d=naDzien(a.data);
  return s.koniec?d>=shiftDay(s.koniec,-2)&&d<=shiftDay(s.koniec,14):a.data>start&&d>=ostatni&&d>=shiftDay(od,14)&&d<=shiftDay(ostatni,14);
 })||null;
}
// "reset": the owner closed it, "koniec": its last day has passed, otherwise null.
export function zamkniecieSezonu(s,archiwum,naDzien,dzis){
 if(!s)return null;
 if(resetSezonu(s,archiwum,naDzien))return "reset";
 return s.koniec&&dzis>s.koniec&&![...dniTabel(s),...Object.keys(s.mecze)].some(d=>d>s.koniec)?"koniec":null;
}
export const walkiDlaSezonu=(s,walki,archiwum,naDzien)=>{const a=resetSezonu(s,archiwum,naDzien);return a?a.walki||[]:walki||[];};
// Seasons shown in the archive: every earlier one and the current one once it is closed.
export const sezonyArchiwum=(liga,archiwum,naDzien,dzis)=>sezonyLigi(liga).filter(k=>Number(k)<Number(liga.aktywny)||!!zamkniecieSezonu(liga.sezony[k],archiwum,naDzien,dzis));
// Every league battle with this gang, earlier seasons included.
export function historiaRywala(liga,klucz,gang,walki,archiwum,naDzien,przed){
 const out=[];
 for(const {sezon,id} of zHistoria(liga,klucz)?.linki?.[gang]||[]){
  const s=liga.sezony[sezon],a=resetSezonu(s,archiwum,naDzien);
  for(const h of historiaZ(s,id,a?.walki||[],naDzien,przed))out.push({...h,sezon:Number(sezon)});
 }
 return [...out.sort((a,b)=>a.dzien<b.dzien?-1:1),...historiaZ(liga.sezony[klucz],gang,walki,naDzien,przed)];
}
// Schedule result first, the saved WALKI result otherwise; never the same battle twice.
export function historiaZ(s,gang,walki,naDzien,przed){
 const out=Object.entries(s?.mecze||{}).filter(([d,m])=>m.rywal===gang&&m.wynik&&d<przed).map(([dzien,m])=>({dzien,wygrana:m.wynik[0]===m.wynik[1]?null:m.wynik[0]>m.wynik[1],wynik:m.wynik}));
 for(const w of walkiSezonu(s,walki,naDzien))if(w.gang===gang&&w.dzien<przed&&w.wygrana!==null&&!out.some(x=>x.dzien===w.dzien||shiftDay(x.dzien,1)===w.dzien))out.push({dzien:w.dzien,wygrana:w.wygrana,wynik:null});
 return out.sort((a,b)=>a.dzien<b.dzien?-1:1);
}
const zapisana=(rozegrane,dzien,rywal)=>rozegrane.some(w=>w.gang===rywal&&w.dzien>=dzien&&w.dzien<=shiftDay(dzien,1));
export function nastepnaWalka(s,walki,naDzien,teraz){
 if(!s)return null;
 const dzis=naDzien(teraz),rozegrane=walkiSezonu(s,walki,naDzien);
 const d=Object.keys(s.mecze).sort().find(x=>x>dzis||(x===dzis&&!s.mecze[x].wynik&&!zapisana(rozegrane,x,s.mecze[x].rywal)));
 return d?{dzien:d,...s.mecze[d]}:null;
}
// Suggestion for the battle form: the newest battle that already started and is not saved yet.
export function sugestiaWalki(s,walki,naDzien,teraz,godzinaTeraz){
 if(!s)return null;
 const dzis=naDzien(teraz),rozegrane=walkiSezonu(s,walki,naDzien);
 const d=Object.keys(s.mecze).sort().reverse().find(x=>(x===dzis?(!s.mecze[x].godz||s.mecze[x].godz<=godzinaTeraz||!!s.mecze[x].wynik):x===shiftDay(dzis,-1))&&!zapisana(rozegrane,x,s.mecze[x].rywal));
 return d?{dzien:d,...s.mecze[d],numer:nastepnyNumer(walki)}:null;
}
export function nastepnyNumer(walki){
 const n=(walki||[]).map(w=>Number(naglowekWalki(w?.nazwa).numer)).filter(v=>Number.isSafeInteger(v)&&v>0&&v<10000);
 return n.length?Math.max(...n)+1:(walki||[]).length+1;
}
export const nazwaWalkiZLigi=(nazwa,numer)=>nazwa+" - Walka "+numer;
export function niepowiazaneNazwy(s,walki,naDzien){
 const m=new Map();
 for(const w of walkiSezonu(s,walki,naDzien)){
  if(w.gang||w.turniej||!kluczGangu(w.nazwa))continue;
  const k=kluczGangu(w.nazwa),x=m.get(k)||{klucz:k,nazwa:w.nazwa,walki:[]};x.walki.push(w.numer);m.set(k,x);
 }
 return [...m.values()].map(x=>{
  const o=Object.entries(s.gangi).filter(([,g])=>!g.nasz).map(([id,g])=>[id,Math.max(...g.klucze.map(k=>podobienstwo(k,x.klucz)))]).sort((a,b)=>b[1]-a[1]);
  return {...x,propozycja:o.length&&o[0][1]>=0.6&&(o.length===1||o[0][1]-o[1][1]>=0.1)?o[0][0]:null};
 });
}
export function sytuacja(s){
 const dni=dniTabel(s),dzien=dni.at(-1);if(!dzien)return null;
 const tabela=tabelaDnia(s,dzien),i=tabela.findIndex(g=>g.nasz);if(i<0)return null;
 const my=tabela[i],wyzej=tabela[i-1]||null,nizej=tabela[i+1]||null;
 const wczesniej=dni.at(-2)?tabelaDnia(s,dni.at(-2)).find(g=>g.nasz)||null:null;
 return {dzien,tabela,my,wyzej,nizej,strata:wyzej?wyzej.kor-my.kor:null,przewaga:nizej?my.kor-nizej.kor:null,awans:wczesniej?wczesniej.poz-my.poz:null};
}
// Season summary: totals come from the last table, single battles only from known league results.
export const sezonyLigi=liga=>Object.keys(liga?.sezony||{}).filter(k=>ostatniDzien(liga.sezony[k])).sort((a,b)=>Number(b)-Number(a));
export function podsumowanieSezonu(liga,klucz,walki,naDzien,dzis,zamkniety=false){
 const s=liga?.sezony?.[klucz],x=s?sytuacja(s):null;if(!x)return null;
 const n=x.tabela.length,suma=x.tabela.reduce((a,g)=>a+g.kor,0),pelna=n>1&&n%2===0&&x.tabela.every((g,i)=>g.poz===i+1);
 // One crown per battle: the balance is shown only for a complete table that adds up.
 const rundy=pelna&&suma%(n/2)===0&&suma/(n/2)>=x.my.kor?suma/(n/2):null;
 const poprzedni=Number(klucz)<Number(liga.aktywny);
 const zakonczony=poprzedni||zamkniety||(!!s.koniec&&(dzis>s.koniec||(x.dzien>=s.koniec&&!!s.mecze[s.koniec]?.wynik)));
 const poz=id=>x.tabela.find(g=>g.id===id)?.poz??n+1;
 const znane=Object.entries(s.mecze).filter(([,m])=>m.wynik).map(([dzien,m])=>({dzien,wynik:m.wynik,nazwa:s.gangi[m.rywal].nazwa,poz:poz(m.rywal),roznica:m.wynik[0]-m.wynik[1]}));
 // Equal margins: beating a stronger gang and losing to a weaker one say more.
 const najlepsza=znane.filter(m=>m.roznica>0).sort((a,b)=>b.roznica-a.roznica||a.poz-b.poz)[0]||null;
 const najgorsza=znane.filter(m=>m.roznica<0).sort((a,b)=>a.roznica-b.roznica||b.poz-a.poz)[0]||null;
 const miejsca=dniTabel(s).map(d=>tabelaDnia(s,d).find(g=>g.nasz)?.poz).filter(Boolean);
 const doDnia=s.koniec||x.dzien,turnieje=walkiSezonu(s,walki,naDzien).filter(w=>w.turniej&&(!poprzedni||w.dzien<=doDnia));
 return {numer:s.numer,nazwa:s.nazwa,dywizja:s.dywizja,zakonczony,dzien:x.dzien,
  niepelny:zakonczony&&!!s.koniec&&x.dzien<s.koniec,ile:n,my:x.my,podium:x.tabela.filter(g=>g.poz<=3),
  rundy,wygrane:x.my.kor,porazki:rundy===null?null:rundy-x.my.kor,dzielnice:rundy===null?null:[x.my.pkt,rundy*DZIELNICE],
  najlepsza,najgorsza,znane:znane.length,miejsca:miejsca.length>1?{pierwsze:miejsca[0],najwyzsze:Math.min(...miejsca),najnizsze:Math.max(...miejsca)}:null,
  turnieje:turnieje.length?{ile:turnieje.length,wygrane:turnieje.filter(w=>w.wygrana===true).length}:null};
}
