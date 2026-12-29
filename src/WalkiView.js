import {SeasonStrategyControl,StrategyPriority} from "./SeasonStrategy";
import {buildStrategyContext} from "./strategyContext.mjs";
import { useState, useEffect, useRef, useLayoutEffect, useMemo } from "react";
import {attendanceKey} from "./walkiAttendance.mjs";
import {useAttendanceView} from "./walkiAttendanceUI";
import { withProtectedOperation, setBattleDraft, measurePerformance, startProtectedBackup } from "./versionGuard";
import { dopasujNick, sugestiaNicku, normNick, poziomLiczba, liczbaNieujemna, kontrolaPoziomu, dopasujDrugiOdczyt, opisPoziomu, obszarPoziomow, scalGraczy, scalAktywnosc, statusAktywnosci, dolaczAktywnosc, kontrolaWalki, udzialProcent, formaPieciu, poprawPoziomHistoryczny, frekwencjaDane, przygotujGraczaDoZapisu, aktywnoscDane, polaczPotwierdzonyDuplikatRankingu, bylyCzlonekOk, nickBylego, rozniGracze, bezpieczneAliasy } from "./walkiQuality";
import { zapiszAutoBackup } from "./firebase";
import { naglowekWalki, etykietaPoziomu, wskaznikWalki, herbPrzeciwnika, tloWalki, GANG_ART_PATH } from "./walkiPresentation";
import { WALKI_PRESENTATION_STYLES } from "./walkiPresentationStyles";
import WarRoastReport from "./WarRoastReport";
import { uporzadkujWalki, statystykiWarRoom, pozycjeWspolnychWalk, WAR_RANK_CRITERIA, formatWarDamage, archiveChronology, smartWarRanking, warCommandCenter, premiumWarAwards } from "./walkiSeason";
import WarSocialReport, {WarSummaryTables} from "./WarSocialReport";
import {profileMember} from "./playerProfile.mjs";
import {levelStatsNote,levelProvisional} from "./levelProgress.mjs";
import {resolveWarStatistics} from "./warStatistics.mjs";
import { WarComparison, WarCommand, WarBadge, WarBadgeGallery } from "./WarRoomPremium";
import { WAR_ROOM_STYLES } from "./walkiSeasonStyles";
import {WarIdentityEmblem,WarMvpCard,WAR_IDENTITY_STYLES} from "./WarIdentityVisual";
import {WAR_IDENTITY_REVIEW_STYLES,HistoricalIdentityReview} from "./WarIdentityReview";
import {newBattleIdentityRosterKey,newBattleIdentityRow,markVerifiedIdentityOverlaps,prepareAutomaticWarIdentityReview,automaticWarIdentityConfirmation,prepareLabHistoricalReview} from "./warIdentityLab.mjs";

// Decorative art must never obscure or replace actual battle information.
function BattleArtwork({ file, fallback, kind = "crest" }) {
  const [failedFile, setFailedFile] = useState(null);
  return (
    <span className={"family-battle-art family-battle-art-"+kind} aria-hidden="true">
      {file && failedFile !== file
        ? <img key={file} src={GANG_ART_PATH+file} alt="" loading="lazy" decoding="async" width={kind==="medal"?128:160} height={kind==="medal"?128:160} onError={()=>setFailedFile(file)}/>
        : <span className="family-battle-art-fallback">{fallback}</span>}
    </span>
  );
}

// Wywołania Gemini idą przez serwer (/api/gemini) — klucze API NIE trafiają do przeglądarki
let kluczIdx = 0;
function nastepnyKlucz() { kluczIdx = (kluczIdx + 1) % 5; }

// Wysyła prompt + obraz na serwer. Zwraca obiekt podobny do Response:
// { ok, status, text(), json() } — przy błędzie text() zawiera JSON błędu Google (jeśli się da)
async function wolajGeminiObraz(prompt, base64, tryb) {
  const r = await fetch("/api/gemini", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, base64, mimeType: "image/jpeg", kluczIdx, ...(tryb?{tryb}:{}) }),
  });
  if (r.ok) return r;
  let surowy = "";
  try { surowy = await r.text(); } catch {}
  let wewn = surowy;
  try { const o = JSON.parse(surowy); if (typeof o.error === "string") wewn = o.error; else if (o.error) wewn = JSON.stringify(o); } catch {}
  return { ok: false, status: r.status, text: async () => wewn, json: async () => { try { return JSON.parse(wewn); } catch { return {}; } } };
}

// Skleja screeny walki pionowo (ranking jest pionowy więc lepiej niż siatka)
async function scaleScreenyWalki(files) {
  const SZEROKOSC = 520;

  // Załaduj wszystkie obrazy
  const obrazy = await Promise.all(files.map(f => new Promise((res) => {
    const img = new Image();
    const url = URL.createObjectURL(f);
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); res(null); };
    img.src = url;
  })));

  // Oblicz wysokości zachowując proporcje
  const wysok = obrazy.map(img => img ? Math.round((img.height / img.width) * SZEROKOSC) : 0);
  const lacznie = wysok.reduce((s, h) => s + h, 0);

  const canvas = document.createElement("canvas");
  canvas.width = SZEROKOSC;
  canvas.height = lacznie;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0a0a1a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let y = 0;
  obrazy.forEach((img, i) => {
    if (!img) return;
    ctx.drawImage(img, 0, y, SZEROKOSC, wysok[i]);
    // Cienka linia między screenami
    if (i < obrazy.length - 1) {
      ctx.strokeStyle = "#ffd70066";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y + wysok[i]);
      ctx.lineTo(SZEROKOSC, y + wysok[i]);
      ctx.stroke();
    }
    y += wysok[i];
  });

  return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
}

// Prompt dla screenów aktywności członków
// Automatyczna poprawka nicków, które AI często ucina na zrzutach ekranu
function planNaprawyNickow(walki, czlonkowie, aliases) {
  const zmiany = Object.create(null);
  (walki || []).forEach(w => (w.gracze || []).forEach(g => {
    const n = dopasujNick(g.nazwa, czlonkowie, aliases, false);
    if (n !== g.nazwa) zmiany[g.nazwa] = n;
  }));
  return zmiany;
}

function zastosujNaprawe(walki, zmiany) {
  return (walki || []).map(w => ({
    ...w,
    gracze: scalGraczy((w.gracze || []).map(g => (zmiany[g.nazwa] ? { ...g, nazwa: zmiany[g.nazwa] } : g))),
  }));
}

function buildActivityPrompt(ileScreenow) {
  const wieloInfo = ileScreenow > 1
    ? `Masz ${ileScreenow} screeny złączone pionowo. Każdego gracza zwróć TYLKO RAZ.`
    : "Masz jeden screen z listą członków gangu.";

  return `Rozpoznaj listę członków gangu z gry The Gang. ${wieloInfo}

Każdy wiersz zawiera:
- numer porządkowy (1, 2, 3...)
- poziom gracza (liczba przy avatarze, np. 1552, 921, 330)
- nazwa gracza (np. "SaMaNtA", "™FAM™Fallven") — skopiuj DOKŁADNIE
- czas ostatniej aktywności: "teraz", "X s. temu", "X min. temu", "X godz. temu", "Xg Ym temu"

Zamień czas na minuty:
- "teraz" lub "online" = 0
- "X s. temu" = 0 (zaokrąglij do 0)
- "X min. temu" = X
- "X godz. temu" = X * 60
- "Xg Ym temu" = X*60 + Y
- "godzinę temu" = 60
- "2 godziny temu" = 120

Zwróć WYŁĄCZNIE JSON (bez markdown):
{"czlonkowie":[{"miejsce":1,"nazwa":"SaMaNtA","minutTemu":4,"poziom":1392},{"miejsce":2,"nazwa":"™FAM™Fallven","minutTemu":120,"poziom":1552}]}

Zwróć każdego gracza TYLKO RAZ. Jeśli poziom albo czas jest nieczytelny, zwróć null. Nie zgaduj cyfr.`;
}

// Analizuje screeny aktywności członków
// Prompt dla scalonego rankingu
function buildBattlePrompt(ileScreenow) {
  const wieloInfo = ileScreenow > 1
    ? `Masz ${ileScreenow} screeny złączone pionowo (oddzielone złotą linią). UWAGA: gracze mogą się powtarzać na granicy screenów — każdego gracza zwróć TYLKO RAZ.`
    : "Masz jeden screen rankingu.";

  return `Rozpoznaj ranking z podsumowania walki gangu w grze The Gang. ${wieloInfo}

Każdy wiersz zawiera:
- miejsce w rankingu (1-20)
- avatar z poziomem gracza (cyfra na avatarze, np. 1349)
- nazwa gracza (np. "SaMaNtA", "™FAM™Fallven") — skopiuj DOKŁADNIE z prefiksami klanu
- obrażenia obok ikony pistoletu
- zdjęte tarcze obok ikony błyskawicy

Format liczb: M=miliony (75,15M=75150000), k=tysiące (828,52k=828520), bez jednostki=dokładna (1 717=1717).
Ignoruj dodatkowe ikonki (korona, tarcza, wózki) — nie zmieniają liczb.

Zwróć WYŁĄCZNIE JSON (bez markdown):
{"gracze":[{"miejsce":1,"nazwa":"SaMaNtA","poziom":1349,"obrazenia":75150000,"tarcze":24}]}

Zwróć każdego gracza TYLKO RAZ (bez duplikatów). Jeśli poziom, obrażenia lub tarcze są nieczytelne, zwróć null. Nie zgaduj cyfr.`;
}

// Analizuje screeny walki (scala je najpierw w jeden obraz)
// Każdy oryginalny ekran analizowany osobno, bez długiej mozaiki.
async function obrazDoOdczytu(file,levels=false,activity=false){
  const img=await new Promise((resolve,reject)=>{
    const image=new Image(),url=URL.createObjectURL(file);
    image.onload=()=>{URL.revokeObjectURL(url);resolve(image);};
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Nie można odczytać obrazu"));};
    image.src=url;
  });
  const c=document.createElement("canvas");
  if(levels){const a=obszarPoziomow(img.width,img.height,activity);c.width=a.outW;c.height=a.outH;c.getContext("2d").drawImage(img,a.x,a.y,a.w,a.h,0,0,c.width,c.height);}
  else{const scale=Math.min(1,1440/img.width,3000/img.height);c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext("2d").drawImage(img,0,0,c.width,c.height); }
  return c.toDataURL("image/jpeg",.96).split(",")[1];
}
async function odczytEkranu(base64,prompt,onProgress){
  let blad;
  for(let i=0;i<3;i++){
    try{
      const response=await wolajGeminiObraz(prompt,base64);
      if(!response.ok)throw new Error("Błąd Gemini "+response.status);
      const data=await response.json();
      const raw=(data.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||"").join("").trim();
      const parsed=JSON.parse(raw.replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\x60\x60\x60$/,"").trim());
      nastepnyKlucz();return parsed;
    }catch(e){blad=e;nastepnyKlucz();if(i<2){onProgress?.("Ponawiam odczyt "+(i+2)+"/3");await new Promise(r=>setTimeout(r,1500));}}
  }
  throw blad;
}
async function odczytajWalki(files,roster,aliases,activity,onProgress){
  const rows=[],errors=[];
  const field=activity?"czlonkowie":"gracze";
  for(let i=0;i<files.length;i++){
    try{
      onProgress?.("Screen "+(i+1)+"/"+files.length+" — ranking i poziomy");
      const image=await obrazDoOdczytu(files[i]);
      const first=await odczytEkranu(image,activity?buildActivityPrompt(1):buildBattlePrompt(1),onProgress);
      if(!Array.isArray(first[field])||!first[field].length)throw new Error("Brak rozpoznanych wierszy");
      let second=[];
      try{
        onProgress?.("Screen "+(i+1)+"/"+files.length+" — kontrola poziomów");
        const zoom=await obrazDoOdczytu(files[i],true,activity);
        const check=await odczytEkranu(zoom,'Odczytaj TYLKO widoczne wiersze listy graczy The Gang. Ignoruj nagłówek własnego profilu, czat i elementy menu. Dla każdego wiersza podaj WYDRUKOWANE miejsce (nie numeruj od 1 ponownie na kolejnym ekranie), nick i poziom przy awatarze. Jeśli miejsce lub cyfra jest nieczytelna wpisz null. Nie zgaduj. JSON: {"gracze":[{"miejsce":12,"nazwa":"Nick","poziom":1234}]}',onProgress);
        if(Array.isArray(check.gracze))second=check.gracze;
      }catch(e){errors.push({blad:"Screen "+(i+1)+": brak drugiego odczytu poziomów"});}
      for(const row of first[field]){
        if(typeof row.nazwa!=="string"||!row.nazwa.trim()||row.nazwa.toLowerCase()==="mob")continue;
        const nazwa=dopasujNick(row.nazwa,roster,aliases);
        const match=dopasujDrugiOdczyt(row,first[field],second,roster,aliases);
        const levels=kontrolaPoziomu(row.poziom,match.wartosc,match.metoda);
        const base={nazwa,nazwaOCR:row.nazwa,sugestiaNicku:sugestiaNicku(row.nazwa,roster,aliases),...levels};
        if(activity)rows.push({...base,minutTemu:liczbaNieujemna(row.minutTemu)});
        else rows.push({...base,miejsce:liczbaNieujemna(row.miejsce),obrazenia:liczbaNieujemna(row.obrazenia),tarcze:liczbaNieujemna(row.tarcze)});
      }
    }catch(e){errors.push({blad:"Screen "+(i+1)+": "+e.message});}
  }
  return {rows,errors};
}
// Główny komponent
export default function WalkiView({ czlonkowie, walki, zapiszWalki, isAdmin, archiwumWalk=[], talie=[], posiadane={}, duplikaty={}, aliases={}, dodajWalke, attendanceQueue, backupWalki=zapiszAutoBackup, onOpenProfile, initialHistory=false, initialBattleId, identityVisual, identityLab:providedIdentityLab, identityOwner=false, levelReady=true, warStatistics, strategyState, canEditStrategy=false, onSaveStrategy }) {
  // UI permission only: a separate trusted write adapter is required before live activation.
  const identityLab=isAdmin&&identityOwner===true?providedIdentityLab:undefined;
  const [pliki, setPliki] = useState([]);
  const [podgladURL, setPodgladURL] = useState([]);
  const [ostatnioUsunieta, setOstatnioUsunieta] = useState(null); // {walka, idx} — do cofnięcia
  const [analizujac, setAnalizujac] = useState(false);
  const [wyniki, setWyniki] = useState(null);
  const [nazwaWalki, setNazwaWalki] = useState("");
  const [wynikWalki, setWynikWalki] = useState(null); // null=nieokreślony, true=wygrana, false=przegrana
  const [waznaWalka, setWaznaWalka] = useState(false);
  const [podglad, setPodglad] = useState(()=>isAdmin&&initialHistory?"historia":"ranking");
  const strategy=useMemo(()=>podglad==="sezon"?buildStrategyContext({strategyState,walki,roster:czlonkowie,ready:levelReady,now:Math.max(warStatistics?.now??0,Date.now())}):null,[strategyState,walki,czlonkowie,levelReady,warStatistics,podglad]);
  const podsumowanieSezonu = useMemo(() => podglad==="sezon"?obliczPodsumowanieSezonu(walki || [], czlonkowie,{ready:levelReady,statistics:warStatistics}):null, [walki, czlonkowie, podglad,levelReady,warStatistics]);
  const [edytowanyGracz, setEdytowanyGracz] = useState(null);
  const [aktywnyScreen, setAktywnyScreen] = useState(0);
  const [zoomScreen,setZoomScreen]=useState(null);
  const [zoomScale,setZoomScale]=useState(1);
  const openZoom=url=>{setZoomScale(1);setZoomScreen(url);};
  useEffect(()=>{if(!zoomScreen)return;const close=e=>{if(e.key==="Escape")setZoomScreen(null);};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close);},[zoomScreen]);
  const [plikiAktywnosci, setPlikiAktywnosci] = useState([]);
  const [podgladAktywnosci, setPodgladAktywnosci] = useState([]);
  const [analizujacAktywnosc, setAnalizujacAktywnosc] = useState(false);
  const [wynikiAktywnosci, setWynikiAktywnosci] = useState(null);
  const [opoznienie, setOpoznienie] = useState("0");
  const [progressAkt, setProgressAkt] = useState("");
  const [zapisWalki,setZapisWalki]=useState(false);
  const blokadaZapisu=useRef(false);
  const [noweAliasy,setNoweAliasy]=useState({});
  const [aktDolaczona,setAktDolaczona]=useState(false);
  const wszyscyAliasy=useMemo(()=>bezpieczneAliasy({...aliases,...noweAliasy},walki||[]),[aliases,noweAliasy,walki]);
  const kontrola=kontrolaWalki(wyniki?.gracze||[],czlonkowie||[]);
  const reviewDraft=useMemo(()=>identityLab&&isAdmin&&wyniki?{id:wyniki.id,nazwa:nazwaWalki.trim(),data:wyniki.dataAnalizy,gracze:wyniki.gracze.map(g=>przygotujGraczaDoZapisu(g,aktDolaczona)),wygrana:wynikWalki,wazna:waznaWalka,wersjaAktywnosci:2,opoznienieAktywnosci:aktDolaczona?liczbaNieujemna(opoznienie):null}:null,[identityLab,isAdmin,wyniki,nazwaWalki,aktDolaczona,wynikWalki,waznaWalka,opoznienie]);
  const identityRosterCurrent=newBattleIdentityRosterKey(identityLab?.data,identityLab?.ready);
  const identityWaiting=!!identityLab&&identityLab.ready!==true;
  const analysisDisabled=!pliki.length||analizujac||analizujacAktywnosc||zapisWalki;
  const identityDraftCurrent=!!(wyniki?.identityRosterKey&&wyniki.identityRosterKey===identityRosterCurrent);
  const identityReview=reviewDraft&&identityDraftCurrent&&edytowanyGracz===null&&!analizujac&&!analizujacAktywnosc?prepareAutomaticWarIdentityReview(identityLab.data,reviewDraft,identityLab.ready,wyniki.identityRosterKey,noweAliasy):null;
  const identityCorrection=identityDraftCurrent?g=>newBattleIdentityRow({...identityLab.data,walkiAliasy:wszyscyAliasy},g):undefined;
  const draftToken=useRef({});
  const dirty=!!(pliki.length||plikiAktywnosci.length||wyniki||wynikiAktywnosci||nazwaWalki.trim());
  useLayoutEffect(()=>{const token=draftToken.current;setBattleDraft(token,dirty);return()=>setBattleDraft(token,false);},[dirty]);
  useEffect(()=>{if(!dirty)return;const warn=e=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[dirty]);
  const odrzucSzkic=()=>{
    if(analizujac||analizujacAktywnosc||blokadaZapisu.current)return;
    if(!window.confirm("Odrzucić niezapisane wyniki i screeny?"))return;
    podgladURL.forEach(u=>URL.revokeObjectURL(u));podgladAktywnosci.forEach(u=>URL.revokeObjectURL(u));
    setPliki([]);setPlikiAktywnosci([]);setPodgladURL([]);setPodgladAktywnosci([]);setWyniki(null);setWynikiAktywnosci(null);setNoweAliasy({});setAktDolaczona(false);setNazwaWalki("");setWynikWalki(null);setWaznaWalka(false);setEdytowanyGracz(null);setZoomScreen(null);
  };

  const handleFiles = (e) => {
    const fs = Array.from(e.target.files || []);
    // Zwolnij stare URL-e
    podgladURL.forEach(u => URL.revokeObjectURL(u));
    const urls = fs.map(f => URL.createObjectURL(f));
    setPliki(fs);
    setPodgladURL(urls);
    setWyniki(null);setAktywnyScreen(0);setAktDolaczona(false);setNoweAliasy({});
  };

  const [progressMsg, setProgressMsg] = useState("");

  const analizuj = (ordinary=false) => withProtectedOperation(async () => {
    if(analysisDisabled||(!ordinary&&identityWaiting))return;
    const identityRosterKey=ordinary?null:newBattleIdentityRosterKey(identityLab?.data,identityLab?.ready);
    setAnalizujac(true);setWyniki(null);setAktDolaczona(false);setEdytowanyGracz(null);
    try{
      const {rows,errors}=await odczytajWalki(pliki,czlonkowie||[],wszyscyAliasy,false,setProgressMsg);
      const merged=scalGraczy(rows);
      const gracze=(identityRosterKey?markVerifiedIdentityOverlaps({...identityLab.data,walkiAliasy:wszyscyAliasy},rows,merged):merged).sort((a,b)=>(b.obrazenia??-1)-(a.obrazenia??-1));
      setWyniki({gracze,bledy:errors,dataAnalizy:new Date().toISOString(),id:crypto.randomUUID(),identityRosterKey});
    }finally{setAnalizujac(false);setProgressMsg("");}
  });

  const handleAktywnosc = (e) => {
    const fs = Array.from(e.target.files || []);
    podgladAktywnosci.forEach(u => URL.revokeObjectURL(u));
    setPlikiAktywnosci(fs);
    setPodgladAktywnosci(fs.map(f => URL.createObjectURL(f)));
    setWynikiAktywnosci(null);setAktDolaczona(false);setProgressAkt("");
    setWyniki(prev=>prev?{...prev,gracze:prev.gracze.filter(g=>!g.tylkoAktywnosc).map(g=>przygotujGraczaDoZapisu(g,false))}:prev);
  };

  const analizujAktywnosc = () => withProtectedOperation(async () => {
    if(!plikiAktywnosci.length||analizujacAktywnosc||analizujac||zapisWalki||!wyniki)return;
    setAnalizujacAktywnosc(true);setAktDolaczona(false);setWynikiAktywnosci(null);
    try{
      const {rows,errors}=await odczytajWalki(plikiAktywnosci,czlonkowie||[],wszyscyAliasy,true,setProgressAkt);
      setWynikiAktywnosci(scalAktywnosc(rows));
      if(errors.length)alert(errors.map(e=>e.blad).join("\n"));
    }finally{setAnalizujacAktywnosc(false);setProgressAkt("");}
  });

  const dołączAktywnoscDoWalki = () => {
    if(!wynikiAktywnosci||!wyniki||edytowanyGracz!==null||analizujac||analizujacAktywnosc||zapisWalki)return;
    if(kontrola.obcy.length||kontrola.duplikaty.length){alert("Najpierw popraw nicki i duplikaty w rankingu. Aktywność nie została dołączona.");return;}
    if(liczbaNieujemna(opoznienie)===null){alert("Podaj poprawne opóźnienie screena.");return;}
    const members=new Set((czlonkowie||[]).map(c=>c.nazwa));
    const aktywnosc=scalAktywnosc(wynikiAktywnosci.map(c=>({...c,nazwa:members.has(c.nazwa)?c.nazwa:dopasujNick(c.nazwaOCR||c.nazwa,czlonkowie||[],wszyscyAliasy)})));
    // A former member kept in this ranking may still be visible on an older activity screen.
    const byli=new Map(wyniki.gracze.filter(g=>bylyCzlonekOk(g,czlonkowie||[])).map(g=>[normNick(g.nazwa),g.nazwa]));
    for(const c of aktywnosc){const byly=!members.has(c.nazwa)&&byli.get(normNick(c.nazwaOCR||c.nazwa));if(byly)c.nazwa=byly;}
    const unknown=aktywnosc.filter(c=>!members.has(c.nazwa)&&byli.get(normNick(c.nazwa))!==c.nazwa);
    if(unknown.length){alert("Nierozpoznane nicki aktywności: "+unknown.map(c=>c.nazwa).join(", ")+". Popraw je przed połączeniem.");return;}
    setWyniki(prev=>({...prev,gracze:dolaczAktywnosc(prev.gracze,aktywnosc,opoznienie).map(g=>{
      if(!identityCorrection||!g.tylkoAktywnosc)return g;
      const source=aktywnosc.find(a=>a.nazwa===g.nazwa);
      // Preserve source OCR for zero-damage activity-only rows without changing attendance.
      return source&&!source.konfliktAktywnosci&&typeof source.nazwaOCR==="string"?{...g,nazwaOCR:source.nazwaOCR,sugestiaNicku:source.sugestiaNicku??null}:g;
    })}));
    setAktDolaczona(true);
  };

  const zapamietajAlias=(raw,name)=>{
    const c=(czlonkowie||[]).find(x=>x.nazwa===name),key=normNick(raw);
    if(!c||!key||c.id==null||key===normNick(name)||["__proto__","constructor","prototype"].includes(key))return;
    if((czlonkowie||[]).some(x=>x.nazwa!==name&&normNick(x.nazwa)===key))return;
    if(rozniGracze(walki||[],raw,name))return;
    setNoweAliasy(old=>({...old,[key]:{id:String(c.id),nazwa:c.nazwa}}));
  };
  const zapiszWalke = () => withProtectedOperation(async () => {
    if(blokadaZapisu.current)return;
    if(analizujac||analizujacAktywnosc||!wyniki||!nazwaWalki.trim()||!wyniki.gracze.length||edytowanyGracz!==null){
      alert("Uzupełnij nazwę, ranking i zakończ edycję.");return;
    }
    if(kontrola.obcy.length||kontrola.duplikaty.length||kontrola.liczby.length){
      alert("Popraw nierozpoznane nicki, duplikaty i niepewne obrażenia/tarcze przed zapisem.");return;
    }
    if(plikiAktywnosci.length&&!aktDolaczona){alert("Dołącz aktualne dane aktywności przed zapisem lub usuń wybrane screeny.");return;}
    if((kontrola.poziomy.length||kontrola.brakujacy.length||wyniki.bledy.length)&&!window.confirm("Są braki lub niepewne dane. Zapisać? Niezweryfikowane poziomy nie będą używane w statystykach."))return;
    blokadaZapisu.current=true;setZapisWalki(true);
    try{
      const walka={id:wyniki.id,nazwa:nazwaWalki.trim(),data:wyniki.dataAnalizy,gracze:wyniki.gracze.map(g=>przygotujGraczaDoZapisu(g,aktDolaczona)),wygrana:wynikWalki,wazna:waznaWalka,wersjaAktywnosci:2,opoznienieAktywnosci:aktDolaczona?liczbaNieujemna(opoznienie):null};
      const identityConfirmation=wyniki.identitySkip?null:automaticWarIdentityConfirmation(identityReview);
      const ok=await measurePerformance("walki.zapis",()=>identityLab?identityLab.save(walka,noweAliasy,identityConfirmation):dodajWalke(walka,noweAliasy),result=>result===true||result==="bez_zmian");
      if(ok!==true&&ok!=="bez_zmian"){alert("Nie zapisano walki. Dane pozostają w formularzu.");return;}
      void startProtectedBackup("walki.backup",()=>backupWalki("zapis_walki"),()=>alert("⚠️ Walka została zapisana, ale nie udało się wykonać kopii zapasowej. Nie dodawaj walki ponownie. Wykonaj kopię w panelu administracyjnym."));
      podgladURL.forEach(u=>URL.revokeObjectURL(u));podgladAktywnosci.forEach(u=>URL.revokeObjectURL(u));
      setWyniki(null);setPliki([]);setPodgladURL([]);setPlikiAktywnosci([]);setPodgladAktywnosci([]);setWynikiAktywnosci(null);setAktDolaczona(false);setNoweAliasy({});
      setNazwaWalki("");setWynikWalki(null);setWaznaWalka(false);
      alert("✓ Zapisano walkę");
    }catch(e){alert("Nie zapisano walki: "+e.message);}
    finally{blokadaZapisu.current=false;setZapisWalki(false);}
  });

  const usunWalke = async (id) => {
    if (!window.confirm("Usunąć tę walkę?")) return;
    const lista = walki || [];
    const idx = lista.findIndex(w => w.id === id);
    const usunieta = idx >= 0 ? lista[idx] : null;
    await zapiszWalki(lista.filter(w => w.id !== id));
    if (usunieta) {
      setOstatnioUsunieta({ walka: usunieta, idx });
      setTimeout(() => setOstatnioUsunieta(cur => (cur && cur.walka.id === usunieta.id ? null : cur)), 30000);
    }
  };

  const cofnijUsuniecie = async () => {
    if (!ostatnioUsunieta) return;
    const { walka, idx } = ostatnioUsunieta;
    const lista = [...(walki || [])];
    if (!lista.some(w => w.id === walka.id)) {
      lista.splice(Math.min(idx, lista.length), 0, walka);
      await zapiszWalki(lista);
    }
    setOstatnioUsunieta(null);
  };

  const zmianyNickow = isAdmin ? planNaprawyNickow(walki, czlonkowie, wszyscyAliasy) : {};
  const liczbaZmianNickow = Object.keys(zmianyNickow).length;
  const naprawNicki = async () => {
    if(!window.confirm(Object.entries(zmianyNickow).map(([a,b])=>a+" → "+b).join("\n")+"\nScalić wskazane nicki w historii?"))return;
    if(!await zapiszAutoBackup("przed_naprawa_walk")){alert("Nie wykonano kopii bezpieczeństwa.");return;}
    const naprawione=zastosujNaprawe(walki,zmianyNickow);
    if(naprawione.some(w=>w.gracze.some(g=>g.konfliktOdczytu))){alert("Scalenie ujawniło rozbieżne obrażenia lub tarcze. Napraw te wpisy ręcznie przed scaleniem.");return;}
    try{await zapiszWalki(naprawione);alert("Scalono nicki w historii.");}catch(e){/* wrapper reports failure */}
  };

  const generujPodsumowanie = () => {
    setPodglad("sezon");
  };

  return (
    <div className="family-walki-view">
      <style data-family-walki-styles>{WALKI_PRESENTATION_STYLES+WAR_IDENTITY_STYLES+(identityLab?WAR_IDENTITY_REVIEW_STYLES:"")}</style>
      {zoomScreen&&<div role="dialog" aria-modal="true" aria-label="Powiększony screen" style={{position:"fixed",inset:0,zIndex:99999,background:"#090910",display:"flex",flexDirection:"column"}}><div style={{display:"flex",gap:12,alignItems:"center",padding:12,color:"#fff"}}><button onClick={()=>setZoomScale(z=>Math.max(1,z-.5))}>−</button><span>{Math.round(zoomScale*100)}%</span><button onClick={()=>setZoomScale(z=>Math.min(4,z+.5))}>+</button><button autoFocus onClick={()=>setZoomScreen(null)} style={{marginLeft:"auto"}}>Zamknij ✕</button></div><div style={{overflow:"auto",flex:1}}><img src={zoomScreen} alt="Oryginalny screen gry" style={{width:zoomScale*100+"%",maxWidth:"none",display:"block"}}/></div></div>}
      {dirty&&<button disabled={analizujac||analizujacAktywnosc||zapisWalki} onClick={odrzucSzkic} style={{marginBottom:8,color:"#f99",background:"#251818",border:"1px solid #633",borderRadius:6,padding:6}}>Odrzuć niezapisany szkic walki</button>}
      {/* Cofnięcie ostatnio usuniętej walki */}
      {ostatnioUsunieta && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, background: "rgba(255,165,0,0.12)", border: "1px solid #fa0", borderRadius: 8, padding: "8px 12px", marginBottom: 12, fontSize: 12, color: "#fa0" }}>
          <span style={{ flex: 1 }}>🗑 Usunięto walkę „{ostatnioUsunieta.walka.nazwa || ostatnioUsunieta.walka.data || "bez nazwy"}"</span>
          <button onClick={cofnijUsuniecie} style={{ padding: "5px 12px", borderRadius: 6, cursor: "pointer", fontSize: 12, fontWeight: "bold", background: "rgba(255,165,0,0.25)", border: "1px solid #fa0", color: "#fa0" }}>↩️ Cofnij</button>
          <button onClick={() => setOstatnioUsunieta(null)} style={{ background: "none", border: "none", color: "var(--family-muted,#888)", cursor: "pointer", fontSize: 14 }}>✕</button>
        </div>
      )}
      {/* Naprawa niedokładnych nicków w historii walk (admin) */}
      {isAdmin && liczbaZmianNickow > 0 && (
        <div style={{ background: "rgba(0,200,255,0.08)", border: "1px solid #0af", borderRadius: 8, padding: "10px 12px", marginBottom: 12, fontSize: 12, color: "#9de" }}>
          🔧 W historii walk jest {liczbaZmianNickow} niedokładnych nicków (np. {Object.entries(zmianyNickow).slice(0, 3).map(([a, b]) => `${a} → ${b}`).join(", ")}).
          <button onClick={naprawNicki} style={{ marginLeft: 10, padding: "4px 12px", borderRadius: 6, cursor: "pointer", fontSize: 12, fontWeight: "bold", background: "rgba(0,170,255,0.2)", border: "1px solid #0af", color: "#0af" }}>Napraw i scal</button>
        </div>
      )}
      <SeasonStrategyControl state={strategyState} ready={levelReady} canEdit={canEditStrategy} onSave={onSaveStrategy}/>
      {/* Tabs — wgrywanie tylko dla admina */}
      <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
        {[
          ...(isAdmin ? [{ id: "ranking", label: "📤 Wgraj walkę" }] : []),
          { id: "historia", label: `📜 Historia (${(walki || []).length})` },
          { id: "sezon", label: "🏆 Podsumowanie sezonu" },
          { id: "liga", label: "⚔️ Liga" },
          ...(archiwumWalk.length > 0 ? [{ id: "archiwum", label: `📚 Poprzednie sezony (${archiwumWalk.length})` }] : []),
        ].map(t => (
          <button key={t.id} onClick={() => { setPodglad(t.id); if (t.id === "sezon") generujPodsumowanie(); }} style={{
            padding: "7px 14px", borderRadius: 8, cursor: "pointer", fontSize: 12,
            background: podglad === t.id ? "var(--family-surface,rgba(255,215,0,0.15))" : "rgba(255,255,255,0.05)",
            border: podglad === t.id ? "1px solid var(--family-tone,#ffd700)" : "1px solid var(--family-line,#2a2a3a)",
            color: podglad === t.id ? "var(--family-tone,#ffd700)" : "var(--family-muted,#888)",
          }}>{t.label}</button>
        ))}
      </div>

      {podglad === "ranking" && isAdmin && (
        <>
          <div style={{ background: "var(--family-surface,rgba(255,215,0,0.06))", border: "1px solid var(--family-line,#b8860b33)", borderRadius: 8, padding: "10px 14px", marginBottom: 14, fontSize: 12, color: "var(--family-tone,#ffd700)" }}>
            🎯 <strong>1. Ranking walki</strong> — wgraj screeny rankingu po walce
            <div style={{ fontSize: 11, color: "var(--family-muted,#aaa)", marginTop: 4 }}>
              Wgraj komplet screenów i kliknij Analizuj. Popraw nicki i duplikaty. Następnie wgraj screeny aktywności, przeanalizuj je, dołącz do rankingu i zapisz walkę. Poziomy są kontrolowane niezależnie w obu źródłach.
            </div>
          </div>

          <div style={{ background: "rgba(0,0,0,0.25)", border: "1px solid var(--family-line,#2a2a3a)", borderRadius: 10, padding: 14, marginBottom: 14 }}>
            {/* Wynik walki */}
            <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
              <div style={{ fontSize: 11, color: "var(--family-muted,#aaa)", alignSelf: "center", flexShrink: 0 }}>Wynik:</div>
              {[
                { val: true, label: "🏆 Wygrana", c: "#0c6", bg: "rgba(0,200,100,0.15)" },
                { val: null, label: "⬜ Nieokreślony", c: "#555", bg: "rgba(255,255,255,0.05)" },
                { val: false, label: "💀 Przegrana", c: "#f55", bg: "rgba(255,50,50,0.12)" },
              ].map(opt => (
                <button key={String(opt.val)} onClick={() => setWynikWalki(opt.val)} style={{
                  flex: 1, padding: "6px 4px", borderRadius: 6, cursor: "pointer", fontSize: 11, fontWeight: wynikWalki === opt.val ? "bold" : "normal",
                  background: wynikWalki === opt.val ? opt.bg : "rgba(255,255,255,0.03)",
                  border: `1px solid ${wynikWalki === opt.val ? opt.c : "#2a2a3a"}`,
                  color: wynikWalki === opt.val ? opt.c : "#444",
                }}>{opt.label}</button>
              ))}
            </div>
            <button onClick={() => setWaznaWalka(v => !v)} style={{
              width: "100%", padding: "7px 4px", borderRadius: 6, cursor: "pointer", fontSize: 11, fontWeight: waznaWalka ? "bold" : "normal",
              background: waznaWalka ? "rgba(255,165,0,0.15)" : "rgba(255,255,255,0.03)",
              border: `1px solid ${waznaWalka ? "#fa0" : "#2a2a3a"}`,
              color: waznaWalka ? "#fa0" : "var(--family-muted,#555)", marginBottom: 8,
            }}>{waznaWalka ? "⭐ Ważna walka" : "☆ Oznacz jako ważną"}</button>
            <input type="text" value={nazwaWalki} onChange={e => setNazwaWalki(e.target.value)}
              placeholder="Nazwa/data walki, np. Walka z 17.05.2026"
              style={{ width: "100%", padding: "8px 10px", background: "var(--family-surface,#12122a)", border: "1px solid var(--family-line,#333)", borderRadius: 6, color: "#fff", fontSize: 13, marginBottom: 10, boxSizing: "border-box" }} />

            <input type="file" accept="image/*" multiple onChange={handleFiles} disabled={analizujac||analizujacAktywnosc||zapisWalki}
              style={{ width: "100%", padding: 8, background: "var(--family-surface,#12122a)", border: "1px solid var(--family-line,#333)", borderRadius: 6, color: "#fff", fontSize: 12, marginBottom: 10 }} />

            {pliki.length > 0 && (
              <div style={{ fontSize: 12, color: "#0c6", marginBottom: 10 }}>
                Wybrano {pliki.length} {pliki.length === 1 ? "plik" : "plików"}
              </div>
            )}

            {identityWaiting&&<p role="status" data-testid="identity-roster-wait" style={{fontSize:12,color:"var(--family-tone,#e5c27b)"}}>Synchronizacja składu FAMILY — analiza z personalizacją będzie dostępna automatycznie po pobraniu aktualnych danych.</p>}
            <button onClick={()=>analizuj()} disabled={analysisDisabled||identityWaiting}
              style={{
                width: "100%", padding: 12,
                background: analysisDisabled||identityWaiting ? "rgba(255,255,255,0.05)" : "var(--btn,linear-gradient(135deg,#b8860b,#ffd700))",
                border: "none", borderRadius: 8, color: analysisDisabled||identityWaiting ? "var(--family-muted,#666)" : "var(--btn-text,#000)",
                fontSize: 14, fontWeight: "bold", cursor: analysisDisabled||identityWaiting ? "not-allowed" : "pointer",
              }}>
              {analizujac ? `⏳ Analizuję...` : `🤖 Analizuj ${pliki.length > 1 ? `${pliki.length} screeny (scalone)` : "screen"}`}
            </button>
            {identityWaiting&&pliki.length>0&&<button type="button" disabled={analysisDisabled} onClick={()=>analizuj(true)} style={{width:"100%",minHeight:44,marginTop:6,background:"transparent",color:"var(--family-tone,#e5c27b)",border:"1px solid var(--family-line,#725c37)",borderRadius:6}}>Kontynuuj bez personalizacji</button>}

            {analizujac && (
              <div style={{ marginTop: 10, background: "var(--family-surface,rgba(255,215,0,0.06))", border: "1px solid var(--family-line,#b8860b33)", borderRadius: 6, padding: 10 }}>
                <div style={{ fontSize: 12, color: "var(--family-tone,#ffd700)", textAlign: "center" }}>{progressMsg || "⏳ Przetwarzam..."}</div>
                <div style={{ height: 4, background: "var(--family-surface,#12122a)", borderRadius: 2, overflow: "hidden", marginTop: 8 }}>
                  <div style={{ height: "100%", width: "100%", background: "linear-gradient(90deg,#b8860b,#ffd700)", animation: "pulse 1.5s ease-in-out infinite" }} />
                </div>
              </div>
            )}
          </div>

          {/* Sekcja aktywności członków */}
          <div style={{ background: "rgba(0,100,200,0.06)", border: "1px solid #6496ff33", borderRadius: 10, padding: 14, marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: "bold", color: "#6496ff", marginBottom: 8 }}>
              👥 2. Aktywność członków <span style={{ fontSize: 10, color: "var(--family-muted,#555)", fontWeight: "normal" }}>(opcjonalne)</span>
            </div>
            <div style={{ fontSize: 11, color: "var(--family-muted,#555)", marginBottom: 10, lineHeight: 1.6 }}>
              Wgraj screeny z zakładki <strong style={{ color: "var(--family-muted,#aaa)" }}>Członkowie</strong> gangu zrobione zaraz po walce.
              Dołączenie aktywności automatycznie ustala obecność według progu (30 min + opóźnienie). To oznaczenie umowne, nie dowód udziału; po zapisie możesz je poprawić w historii.
            </div>

            {plikiAktywnosci.length>0&&<button type="button" disabled={analizujac||analizujacAktywnosc||zapisWalki} onClick={()=>handleAktywnosc({target:{files:[]}})} style={{minHeight:44,marginBottom:8,background:"#211a1a",color:"#f99",border:"1px solid #633",borderRadius:6}}>Usuń screeny aktywności</button>}
            {/* Opóźnienie */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <div style={{ fontSize: 11, color: "var(--family-muted,#aaa)", flexShrink: 0 }}>Ile minut po walce robisz screen?</div>
              <input type="number" value={opoznienie} onChange={e => {setOpoznienie(e.target.value);setAktDolaczona(false);}}
                min="0" style={{
                  width: 60, padding: "4px 8px", background: "var(--family-surface,#12122a)", border: "1px solid #6496ff44",
                  borderRadius: 6, color: "#6496ff", fontSize: 14, fontWeight: "bold", textAlign: "center"
                }}/>
              <div style={{ fontSize: 10, color: "var(--family-muted,#555)" }}>min (próg: {30 + (parseInt(opoznienie)||0)} min)</div>
            </div>

            <input type="file" accept="image/*" multiple onChange={handleAktywnosc} disabled={analizujacAktywnosc||analizujac||zapisWalki}
              style={{ width: "100%", padding: 8, background: "var(--family-surface,#12122a)", border: "1px solid var(--family-line,#333)", borderRadius: 6, color: "#fff", fontSize: 12, marginBottom: 8 }} />

            {plikiAktywnosci.length > 0 && (
              <div style={{ fontSize: 11, color: "#6496ff", marginBottom: 8 }}>
                Wybrano {plikiAktywnosci.length} {plikiAktywnosci.length === 1 ? "plik" : "pliki"} aktywności
              </div>
            )}

            <button onClick={analizujAktywnosc} disabled={plikiAktywnosci.length === 0 || analizujacAktywnosc || analizujac || zapisWalki || !wyniki}
              style={{
                width: "100%", padding: 10,
                background: plikiAktywnosci.length === 0 || analizujacAktywnosc ? "rgba(255,255,255,0.05)" : "linear-gradient(135deg,#1a3a8f,#6496ff)",
                border: "none", borderRadius: 8,
                color: plikiAktywnosci.length === 0 || analizujacAktywnosc ? "var(--family-muted,#666)" : "#fff",
                fontSize: 13, fontWeight: "bold",
                cursor: plikiAktywnosci.length === 0 || analizujacAktywnosc ? "not-allowed" : "pointer",
              }}>
              {analizujacAktywnosc ? "⏳ Analizuję aktywność..." : "🤖 Analizuj aktywność"}
            </button>

            {progressAkt && (
              <div style={{ marginTop: 8, fontSize: 11, color: "#6496ff", textAlign: "center" }}>{progressAkt}</div>
            )}

            {podgladAktywnosci.length>0&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:8}}>{podgladAktywnosci.map((url,i)=><button key={i} onClick={()=>openZoom(url)}>🔍 Aktywność {i+1}</button>)}</div>}
            {/* Wyniki aktywności */}
            {wynikiAktywnosci && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11, color: "var(--family-muted,#aaa)", marginBottom: 6 }}>
                  <strong style={{ color: "#fa0" }}>{wynikiAktywnosci.filter(c=>statusAktywnosci(c,opoznienie)==="mozliwa").length} możliwie aktywnych</strong> · <strong>{wynikiAktywnosci.filter(c=>statusAktywnosci(c,opoznienie)==="brak_oznak").length} bez oznak</strong> · {wynikiAktywnosci.filter(c=>statusAktywnosci(c,opoznienie)==="brak_danych").length} bez danych
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 10 }}>
                  {wynikiAktywnosci.map((c,i) => (
                    <div key={i} style={{
                      fontSize: 10, padding: "2px 8px", borderRadius: 12,
                      background:"rgba(255,255,255,.05)",border:"1px solid var(--family-line,#444)",color:statusAktywnosci(c,opoznienie)==="mozliwa"?"#fa0":"var(--family-muted,#aaa)",
                    }}>
                      {c.nazwa} {c.poziomNiepewny?<span title={opisPoziomu(c)}>⚠ {opisPoziomu(c)}</span>:""}
                      <span style={{ color: "var(--family-muted,#555)", marginLeft: 3 }}>{c.minutTemu??"?"} min</span>
                      <span style={{color:"#6496ff",marginLeft:3}}>L{c.poziom??"?"}</span>
                      {!(czlonkowie||[]).some(x=>x.nazwa===c.nazwa)&&<select value="" onChange={e=>{const name=e.target.value;if(!name)return;zapamietajAlias(c.nazwaOCR||c.nazwa,name);setWynikiAktywnosci(old=>scalAktywnosc(old.map((v,j)=>j===i?{...v,nazwa:name,sugestiaNicku:null}:v)));setAktDolaczona(false);}}><option value="">{c.sugestiaNicku?"Sugestia: "+c.sugestiaNicku+" — wybierz":"Dopasuj…"}</option>{(czlonkowie||[]).map(x=><option key={x.id} value={x.nazwa}>{x.nazwa}</option>)}</select>}
                    </div>
                  ))}
                </div>
                {wyniki&&(kontrola.obcy.length>0||kontrola.duplikaty.length>0)&&<p style={{color:"#fa0",fontSize:12}}>Najpierw popraw nierozpoznane nicki i duplikaty w rankingu poniżej.</p>}
                {wyniki && (
                  <button onClick={dołączAktywnoscDoWalki} disabled={!!(kontrola.obcy.length||kontrola.duplikaty.length||edytowanyGracz!==null||analizujac||analizujacAktywnosc||zapisWalki)} style={{
                    width: "100%", padding: 8, background: "rgba(0,200,100,0.15)",
                    border: "1px solid #0c633", borderRadius: 6,
                    color: "#0c6", fontSize: 12, fontWeight: "bold", cursor: "pointer",
                  }}>
                    {aktDolaczona?"✓ Aktywność i obecność dołączone":"➕ Dołącz aktywność do wyników walki"}
                  </button>
                )}
              </div>
            )}
          </div>

          {wyniki && (
            <div style={{ background: "rgba(0,0,0,0.3)", border: "1px solid var(--family-line,#2a2a3a)", borderRadius: 10, padding: 14, marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
                <div style={{ fontWeight: "bold", color: "var(--family-tone,#ffd700)", fontSize: 14 }}>📊 Ranking — {wyniki.gracze.length} graczy</div>
                <button onClick={zapiszWalke} disabled={zapisWalki||analizujac||analizujacAktywnosc||edytowanyGracz!==null} style={{
                  padding: "8px 16px", background: "linear-gradient(135deg,#0c6,#0fa)", border: "none", borderRadius: 8,
                  color: "#000", fontSize: 12, fontWeight: "bold", cursor: "pointer",
                }}>{zapisWalki?"Zapisywanie…":"✓ Zapisz walkę"}</button>
              </div>

              {identityLab&&<div data-testid="identity-draft-status" role="status" style={{padding:8,border:"1px solid var(--family-line,#725c37)",borderRadius:6,marginBottom:8,color:"var(--family-tone,#e5c27b)",fontSize:12}}>{identityReview? <>{wyniki.identitySkip?"Ta walka zostanie zapisana bez personalizacji.":<>Automatyczne dopasowanie: {identityReview.rows.filter(r=>r.memberId!==null).length}/{identityReview.rows.length}. {identityReview.rows.some((r,i)=>r.memberId===null&&!wyniki.gracze[i]?.bylyCzlonek)?"Przy niepewnym wierszu wybierz gracza. Bez korekty pozostanie bez personalizacji.":"Zapis walki utrwali dopasowania bez dodatkowego potwierdzenia."}</>}<button type="button" disabled={zapisWalki} onClick={()=>setWyniki(old=>({...old,identitySkip:!old.identitySkip}))} style={{display:"block",marginTop:6,minHeight:44,maxWidth:"100%",whiteSpace:"normal",color:"var(--family-tone,#e5c27b)",background:"var(--family-surface,#302719)",border:"1px solid var(--family-line,#725c37)",borderRadius:6,padding:6}}>{wyniki.identitySkip?"Włącz personalizację":"Wyłącz personalizację tej walki (np. stary screen)"}</button></>:identityDraftCurrent?"Dokończ korektę rankingu, aby zweryfikować dopasowania.":"Brak aktualnego składu do personalizacji. Ponów odczyt po ustabilizowaniu danych lub zapisz zwykłą walkę."}</div>}
              {aktDolaczona&&<div role="status" data-testid="draft-attendance" style={{padding:8,border:"1px solid #395c48",borderRadius:6,fontSize:12,marginBottom:8}}>Obecność do zapisu: 🟢 {wyniki.gracze.filter(g=>g.bylNaWalce===true).length} obecnych · 🔴 {wyniki.gracze.filter(g=>g.bylNaWalce===false).length} nieobecnych · ⚪ {wyniki.gracze.filter(g=>g.bylNaWalce==null).length} nieustalonych. Zapisz walkę, aby utrwalić te statusy.</div>}
              <div style={{padding:8,border:"1px solid var(--family-line,#444)",borderRadius:6,fontSize:12,marginBottom:8}}>
                Rozpoznano {kontrola.rozpoznano}/{(czlonkowie||[]).length} członków.
                {Object.entries({Brakujacy:kontrola.brakujacy,"Nierozpoznane nicki":kontrola.obcy,Duplikaty:kontrola.duplikaty,"Poziomy do sprawdzenia":kontrola.poziomy,"Liczby do sprawdzenia":kontrola.liczby}).map(([label,rows])=>rows.length>0&&<div key={label} style={{color:"#fa0"}}>{label}: {rows.join(", ")}</div>)}
              </div>
              {wyniki.bledy.length > 0 && (
                <div style={{ background: "rgba(255,50,50,0.08)", border: "1px solid #f5544455", borderRadius: 6, padding: 8, marginBottom: 10, fontSize: 11, color: "#f55" }}>
                  ⚠️ Błędy: {wyniki.bledy.map(b => b.blad).join(", ")}
                </div>
              )}

              {/* Podgląd screena(ów) */}
              {podgladURL.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  {podgladURL.length > 1 && (
                    <div style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
                      {podgladURL.map((_, i) => (
                        <button key={i} onClick={() => setAktywnyScreen(i)} style={{
                          padding: "3px 10px", fontSize: 11, borderRadius: 5, cursor: "pointer",
                          background: aktywnyScreen === i ? "var(--family-surface,rgba(255,215,0,0.2))" : "rgba(255,255,255,0.05)",
                          border: aktywnyScreen === i ? "1px solid #ffd700" : "1px solid var(--family-line,#333)",
                          color: aktywnyScreen === i ? "#ffd700" : "var(--family-muted,#888)",
                        }}>Screen {i + 1}</button>
                      ))}
                    </div>
                  )}
                  <img
                    src={podgladURL[aktywnyScreen]}
                    role="button" tabIndex={0} onClick={()=>openZoom(podgladURL[aktywnyScreen])} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openZoom(podgladURL[aktywnyScreen]);}}}
                    alt={`Screen ${aktywnyScreen + 1}`}
                    style={{ width: "100%", maxHeight: 320, objectFit: "contain", borderRadius: 8, border: "1px solid var(--family-line,#333)", background: "#0a0a1a" }}
                  />
                  <div style={{ fontSize: 10, color: "var(--family-muted,#555)", textAlign: "center", marginTop: 4 }}>
                    📸 Kliknij screen, aby powiększyć i porównać wyniki
                  </div>
                </div>
              )}

              <div style={{ fontSize: 12, color: "var(--family-muted,#aaa)", marginBottom: 8 }}>
                ✏️ Kliknij gracza żeby edytować • ✕ żeby usunąć z listy
              </div>
              <RankingTabelaEdycja
                gracze={wyniki.gracze}
                edytowanyGracz={edytowanyGracz}
                setEdytowanyGracz={setEdytowanyGracz}
                czlonkowie={czlonkowie||[]} zapamietajAlias={zapamietajAlias} walki={walki||[]}
                aktywnoscDolaczona={aktDolaczona} identityCorrection={identityCorrection} disabled={zapisWalki||analizujac||analizujacAktywnosc}
                onChange={(now) => setWyniki(w => ({ ...w, gracze: now }))}
              />
            </div>
          )}
        </>
      )}

      {podglad === "historia" && (
        <HistoriaWalk initialBattleId={initialBattleId} walki={walki || []} usunWalke={usunWalke} isAdmin={isAdmin} zapiszWalki={zapiszWalki} attendanceQueue={attendanceQueue} identityVisual={identityVisual} identityLab={identityLab} />
      )}

      {podglad === "sezon" && (
        <><StrategyPriority context={strategy} onOpenProfile={onOpenProfile}/><PodsumowanieSezonu podsumowanie={podsumowanieSezonu} zapiszWalki={zapiszWalki} walki={walki || []}
          isAdmin={isAdmin} czlonkowie={czlonkowie || []} talie={talie} posiadane={posiadane} duplikaty={duplikaty} previousSeason={archiveChronology(archiwumWalk)[0]} onOpenProfile={onOpenProfile} identityVisual={identityVisual} /></>
      )}

      {podglad === "liga" && (
        <LigaView isAdmin={isAdmin} zapiszWalki={zapiszWalki} walki={walki || []} />
      )}

      {podglad === "archiwum" && (
        <ArchiwumSezonow archiwum={archiwumWalk} />
      )}
    </div>
  );
}

function RankingTabelaEdycja({ gracze, edytowanyGracz, setEdytowanyGracz, onChange, czlonkowie=[], zapamietajAlias, walki=[], aktywnoscDolaczona=false, identityCorrection, disabled=false }) {
  const [tempVal, setTempVal] = useState({});

  const fmt = (n) => {
    if (n >= 1000000) return (n / 1000000).toFixed(2).replace(".", ",") + "M";
    if (n >= 1000) return (n / 1000).toFixed(2).replace(".", ",") + "k";
    return n==null?"?":n.toString();
  };

  const parseLiczbe = (s) => {
    const clean = String(s??"").replace(",", ".").trim();
    if(/^\d+(?:\.\d+)?[km]$/i.test(clean))return liczbaNieujemna(Math.round(parseFloat(clean)*(/m$/i.test(clean)?1e6:1e3)));
    return liczbaNieujemna(clean);
  };

  const startEdycji = (i) => {
    setEdytowanyGracz(i);
    setTempVal({ nazwaWybrana:false,nazwa: gracze[i].sugestiaNicku||gracze[i].nazwa, obrazenia: String(gracze[i].obrazenia??""), tarcze: String(gracze[i].tarcze??""), poziom: String(gracze[i].poziom || ""), poziomAkt:String(gracze[i].poziomAkt||""),potwierdzLvl:false,potwierdzLvlAkt:false });
  };

  const zapiszEdycje = (i) => {
    const now = [...gracze];
    const g=now[i],byly=bylyCzlonekOk(g,czlonkowie)&&tempVal.nazwa===g.nazwa,nazwa=byly?g.nazwa:dopasujNick(tempVal.nazwa,czlonkowie,{},false);
    if(!byly&&!czlonkowie.some(c=>c.nazwa===nazwa)){alert("Wybierz prawidłowy nick członka.");return;}
    if(aktywnoscDolaczona&&nazwa!==g.nazwa){alert("Usuń lub ponownie wybierz screeny aktywności przed zmianą nicku, żeby nie przypisać aktywności innej osobie.");return;}
    if(now.some((v,j)=>j!==i&&v.nazwa===nazwa)){alert("Ten członek jest już w rankingu. Jeśli liczby są zgodne, użyj przycisku Połącz; w przeciwnym razie porównaj oba wpisy ze screenem.");return;}
    if(!byly&&!potwierdzInnegoGracza(g,nazwa))return;
    const obr=parseLiczbe(tempVal.obrazenia),tarcze=liczbaNieujemna(tempVal.tarcze),lvl=poziomLiczba(tempVal.poziom),lvlAkt=poziomLiczba(tempVal.poziomAkt);
    if(obr===null||tarcze===null||(tempVal.poziom&&!lvl)||(tempVal.poziomAkt&&!lvlAkt)){alert("Sprawdź liczby.");return;}
    if(nazwa!==g.nazwa)zapamietajAlias?.(g.nazwaOCR||g.nazwa,nazwa);
    now[i]={...g,nazwa,sugestiaNicku:null,obrazenia:obr,tarcze,poziom:lvl,poziomAkt:lvlAkt,poziomNiepewny:!lvl||(!tempVal.potwierdzLvl&&!!g.poziomNiepewny),poziomAktNiepewny:!tempVal.potwierdzLvlAkt&&!!g.poziomAktNiepewny,poziomAktRecznie:!!(g.poziomAktRecznie||tempVal.potwierdzLvlAkt||lvlAkt!==(g.poziomAkt??null)),konfliktOdczytu:false};
    if(!byly)delete now[i].bylyCzlonek;
    if(identityCorrection&&!byly){
      const chosen=czlonkowie.filter(c=>c.nazwa===nazwa);
      if(chosen.length===1&&tempVal.nazwaWybrana&&tempVal.nazwa===nazwa){
        zapamietajAlias?.(g.nazwaOCR||g.nazwa,nazwa);
        now[i]={...now[i],memberId:String(chosen[0].id),identityManualMemberId:String(chosen[0].id)};delete now[i].identityOverlapMemberId;
      }else if(nazwa!==g.nazwa){
        delete now[i].identityManualMemberId;delete now[i].identityOverlapMemberId;delete now[i].memberId;
      }
    }
    now.sort((a, b) => b.obrazenia - a.obrazenia);
    onChange(now);
    setEdytowanyGracz(null);
  };

  const potwierdzInnegoGracza=(g,cel)=>{
    const raw=g.nazwaOCR||g.nazwa;
    return !rozniGracze(walki,raw,cel)||window.confirm(raw+" i "+cel+" grali w tej samej walce z różnymi wynikami, więc to dwie różne osoby. Na pewno przypisać ten wynik graczowi "+cel+"?");
  };
  // Explicit choice only: the result stays with a player who already left the roster.
  const zachowajBylego=(i)=>{
    const g=gracze[i];if(!g||disabled||edytowanyGracz!==null)return;
    if(aktywnoscDolaczona){alert("Najpierw odłącz screeny aktywności, aby zmienić nick.");return;}
    const raw=String(g.nazwaOCR||g.nazwa||"").trim(),znany=nickBylego(raw,czlonkowie,walki),nazwa=znany||raw;
    const next={...g,nazwa,bylyCzlonek:true,sugestiaNicku:null};
    delete next.memberId;delete next.identityManualMemberId;delete next.identityOverlapMemberId;
    if(!bylyCzlonekOk(next,czlonkowie)){alert("Ten nick należy do obecnego członka albo jest nieczytelny. Wybierz gracza z listy.");return;}
    if(gracze.some((v,j)=>j!==i&&normNick(v.nazwa)===normNick(nazwa))){alert("Ten gracz jest już w rankingu. Porównaj wpisy ze screenem.");return;}
    if(!znany&&!window.confirm("Nie ma gracza "+nazwa+" w walkach tego sezonu. Sprawdź nick na screenie. Zapisać go jako byłego członka?"))return;
    onChange(gracze.map((row,j)=>j===i?next:row));
  };
  const cofnijBylego=(i)=>{
    if(disabled||edytowanyGracz!==null)return;
    if(aktywnoscDolaczona){alert("Najpierw odłącz screeny aktywności, aby zmienić nick.");return;}
    onChange(gracze.map((row,j)=>{if(j!==i)return row;const back={...row,nazwa:row.nazwaOCR||row.nazwa};delete back.bylyCzlonek;return back;}));
  };
  // One explicit selection in the existing result row, no second approval panel.
  const wybierzTozsamosc=(i,value)=>{
    if(!identityCorrection||disabled||edytowanyGracz!==null||!value)return;
    const matches=czlonkowie.filter(c=>String(c.id)===value);
    const g=gracze[i];if(matches.length!==1||!g)return;
    const m=matches[0];
    if(aktywnoscDolaczona&&m.nazwa!==g.nazwa){alert("Najpierw odłącz screeny aktywności, aby zmienić nick.");return;}
    if(gracze.some((v,j)=>j!==i&&normNick(v.nazwa)===normNick(m.nazwa))){alert("Ten członek jest już w rankingu. Porównaj wpisy ze screenem.");return;}
    if(!potwierdzInnegoGracza(g,m.nazwa))return;
    zapamietajAlias?.(g.nazwaOCR||g.nazwa,m.nazwa);
    onChange(gracze.map((row,j)=>{if(j!==i)return row;const corrected={...row,nazwa:m.nazwa,sugestiaNicku:null,memberId:value,identityManualMemberId:value};delete corrected.identityOverlapMemberId;delete corrected.bylyCzlonek;return corrected;}));
  };
  const usun = (i) => {if(aktywnoscDolaczona){alert("Przed usunięciem wiersza usuń lub ponownie wybierz screeny aktywności.");return;}onChange(gracze.filter((_, idx) => idx !== i));};
  const polacz=(i,target)=>{
    const next=polaczPotwierdzonyDuplikatRankingu(gracze,i,target,czlonkowie);
    if(!next){alert("Odczyty obrażeń lub tarcz różnią się. Sprawdź oba wpisy ręcznie.");return;}
    if(!window.confirm("Połączyć "+gracze[i].nazwa+" z "+target+"? Obrażenia nie zostaną zsumowane."))return;
    zapamietajAlias?.(gracze[i].nazwaOCR||gracze[i].nazwa,target);
    const chosen=czlonkowie.filter(c=>c.nazwa===target);
    onChange(identityCorrection&&chosen.length===1?next.map(g=>{if(g.nazwa!==target)return g;const corrected={...g,memberId:String(chosen[0].id),identityManualMemberId:String(chosen[0].id)};delete corrected.identityOverlapMemberId;return corrected;}):next);setEdytowanyGracz(null);
  };

  const dodajGracza = () => {
    if(aktywnoscDolaczona){alert("Przed dodaniem gracza usuń lub ponownie wybierz screeny aktywności.");return;}
    const now = [...gracze, { nazwa: "Nowy gracz", poziom: 0, obrazenia: 0, tarcze: 0 }];
    onChange(now);
    setEdytowanyGracz(now.length - 1);
    setTempVal({ nazwa: "", obrazenia: "0", tarcze: "0", poziom: "", poziomAkt:"" });
  };

  const max = Math.max(1, ...gracze.map(g => g.obrazenia));
  const total=gracze.reduce((sum,g)=>sum+(g.obrazenia||0),0);

  return (
    <div><datalist id="walki-roster">{czlonkowie.map(c=><option key={c.id} value={c.nazwa}/>)}</datalist>
      {gracze.map((g, i) => {
        const kolor = i === 0 ? "#ffd700" : i === 1 ? "#c0c0c0" : i === 2 ? "#cd7f32" : "#888";
        const edytuje = edytowanyGracz === i;
        const cel=g.sugestiaNicku;
        const byly=bylyCzlonekOk(g,czlonkowie);
        const nieznany=!byly&&!!g.nazwaOCR&&!czlonkowie.some(c=>c.nazwa===g.nazwa);
        const identityReason=byly?null:identityCorrection?.(g)?.reason;
        const duplikat=cel&&!czlonkowie.some(c=>c.nazwa===g.nazwa)&&gracze.some((v,j)=>j!==i&&v.nazwa===cel);
        return (
          <div key={i} style={{
            borderLeft: `3px solid ${kolor}`, borderRadius: 6, marginBottom: 4,
            background: edytuje ? "var(--family-surface,rgba(255,215,0,0.08))" : i < 3 ? `linear-gradient(90deg,${kolor}11,transparent)` : "rgba(255,255,255,0.02)",
            border: edytuje ? `1px solid ${kolor}88` : undefined,
          }}>
            {duplikat&&!aktywnoscDolaczona&&!edytuje&&<div className="walki-ocr-duplicate" style={{padding:8,color:"#fa0",fontSize:12}}>Możliwy duplikat: {g.nazwa} → {cel} <button type="button" onClick={()=>polacz(i,cel)} style={{display:"block",minHeight:44,color:"var(--family-tone,#ffd700)",background:"var(--family-surface,#302719)",border:"1px solid #8b713d",borderRadius:6,marginTop:4}}>Połącz jako {cel}</button></div>}
            {nieznany&&!edytuje&&<div data-testid="unknown-player" style={{padding:10,color:"#ffc480",fontSize:13,lineHeight:1.4,overflowWrap:"anywhere"}}>
              <strong>{g.nazwa}: nie ma go w składzie</strong>
              <button type="button" disabled={disabled||edytowanyGracz!==null} onClick={()=>zachowajBylego(i)} style={{display:"block",width:"100%",minHeight:44,marginTop:6,padding:"8px 10px",textAlign:"left",font:"inherit",fontWeight:"bold",color:"var(--btn-text,#000)",background:"var(--btn,linear-gradient(135deg,#b8860b,#ffd700))",border:"none",borderRadius:6}}>Były członek, zachowaj jego wynik</button>
              <span style={{display:"block",marginTop:6,color:"var(--family-muted,#aaa)"}}>Zły odczyt nicku? {identityReason?"Wybierz gracza z listy poniżej.":"Kliknij wiersz i wybierz gracza."}</span>
            </div>}
            {byly&&!edytuje&&<div data-testid="former-player" style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:8,padding:"4px 10px",color:"#93d0a8",fontSize:13}}>
              <span>Były członek. Wynik zostaje przy nim.</span>
              <button type="button" disabled={disabled||edytowanyGracz!==null||aktywnoscDolaczona} onClick={()=>cofnijBylego(i)} style={{minHeight:44,padding:"6px 14px",font:"inherit",color:"var(--family-tone,#ffd700)",background:"none",border:"1px solid var(--family-line,#725c37)",borderRadius:6}}>Cofnij</button>
            </div>}
            {identityReason&&!edytuje&&<div style={{padding:"7px 10px",color:"#ffc480",fontSize:12,overflowWrap:"anywhere"}}>
              <label>Tożsamość: {identityReason}
                <select aria-label={"Wybierz gracza dla "+g.nazwa} value="" disabled={disabled||edytowanyGracz!==null} onChange={e=>wybierzTozsamosc(i,e.target.value)} style={{display:"block",width:"100%",minWidth:0,maxWidth:"100%",minHeight:44,background:"var(--family-surface,#302719)",color:"#fff",border:"1px solid #927646",borderRadius:6,marginTop:4}}>
                  <option value="">Wybierz właściwego gracza…</option>
                  {czlonkowie.map(c=><option key={c.id} value={String(c.id)} disabled={(aktywnoscDolaczona&&g.nazwa!==c.nazwa)||gracze.some((r,j)=>j!==i&&normNick(r.nazwa)===normNick(c.nazwa))}>{c.nazwa}</option>)}
                </select>
              </label>
              {g.konfliktOdczytu&&<small>Sprawdź również obrażenia i tarcze w edycji.</small>}
              {aktywnoscDolaczona&&<small>Zmiana na inny nick wymaga odłączenia aktywności.</small>}
            </div>}
            {edytuje ? (
              // TRYB EDYCJI
              <div style={{ padding: "8px 10px" }}>
                <div style={{ fontSize: 11, color: "var(--family-tone,#ffd700)", marginBottom: 6 }}>✏️ Edytujesz gracza #{i + 1}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <input value={tempVal.nazwa} onChange={e => setTempVal(v => ({ ...v, nazwa: e.target.value,nazwaWybrana:true }))}
                    placeholder="Nazwa gracza" list="walki-roster"
                    style={{ padding: "5px 8px", background: "var(--family-surface,#12122a)", border: "1px solid var(--family-line,#444)", borderRadius: 4, color: "#fff", fontSize: 12 }} />
                  <div style={{ display: "flex", gap: 6 }}>
                    <div style={{ flex: 2 }}>
                      <div style={{ fontSize: 10, color: "var(--family-muted,#888)", marginBottom: 2 }}>🔫 Obrażenia (np. 27,25M lub 828k)</div>
                      <input value={tempVal.obrazenia} onChange={e => setTempVal(v => ({ ...v, obrazenia: e.target.value }))}
                        style={{ width: "100%", padding: "5px 8px", background: "var(--family-surface,#12122a)", border: "1px solid var(--family-line,#444)", borderRadius: 4, color: "var(--family-tone,#ffd700)", fontSize: 12, boxSizing: "border-box" }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 10, color: "var(--family-muted,#888)", marginBottom: 2 }}>🛡️ Tarcze</div>
                      <input value={tempVal.tarcze} onChange={e => setTempVal(v => ({ ...v, tarcze: e.target.value }))}
                        style={{ width: "100%", padding: "5px 8px", background: "var(--family-surface,#12122a)", border: "1px solid var(--family-line,#444)", borderRadius: 4, color: "#87CEEB", fontSize: 12, boxSizing: "border-box" }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 10, color: "var(--family-muted,#888)", marginBottom: 2 }}>⚡ Poziom (lvl)</div>
                      <input type="number" value={tempVal.poziom} onChange={e => setTempVal(v => ({ ...v, poziom: e.target.value,potwierdzLvl:false }))}
                        placeholder="np. 550"
                        style={{ width: "100%", padding: "5px 8px", background: "var(--family-surface,#12122a)", border: "1px solid #6496ff44", borderRadius: 4, color: "#6496ff", fontSize: 12, boxSizing: "border-box" }} />
                    </div>
                  </div>
                  <div style={{fontSize:11,color:"#fa0"}}>Ranking: {g.poziomPierwszy??"—"} / {g.poziomDrugi??"—"} · {opisPoziomu(g)}<br/>Wszystkie odczyty: {(g.poziomOdczyty||[]).join(" / ")||"—"}<br/>Aktywność: {g.poziomAktPierwszy??"—"} / {g.poziomAktDrugi??"—"} {g.poziomAktNiepewny?opisPoziomu({poziomNiepewny:true,poziomPowod:g.poziomAktPowod}):""}{g.poziomAktRecznie&&<div>Ręczna korekta: {g.poziomAkt??"—"}</div>}{(g.poziomAktHistoriaOdczytow||[]).length>0&&<details><summary>Historia odczytów aktywności</summary>{g.poziomAktHistoriaOdczytow.map((v,j)=><div key={j}>{v.pierwszy??"—"} / {v.drugi??"—"} · {(v.odczyty||[]).join(", ")} · {v.powod||"—"}</div>)}</details>}</div>
                  <label style={{fontSize:11}}>Poziom ze screena aktywności <input type="number" value={tempVal.poziomAkt} onChange={e=>setTempVal(v=>({...v,poziomAkt:e.target.value,potwierdzLvlAkt:false}))}/></label>
                  {g.poziomNiepewny&&<label style={{fontSize:11}}><input type="checkbox" checked={!!tempVal.potwierdzLvl} onChange={e=>setTempVal(v=>({...v,potwierdzLvl:e.target.checked}))}/> Sprawdziłem poziom rankingu na screenie</label>}
                  {g.poziomAktNiepewny&&<label style={{fontSize:11}}><input type="checkbox" checked={!!tempVal.potwierdzLvlAkt} onChange={e=>setTempVal(v=>({...v,potwierdzLvlAkt:e.target.checked}))}/> Sprawdziłem poziom aktywności na screenie</label>}
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => zapiszEdycje(i)} style={{ flex: 1, padding: "6px", background: "rgba(0,200,100,0.15)", border: "1px solid #0c6", borderRadius: 5, color: "#0c6", cursor: "pointer", fontSize: 12, fontWeight: "bold" }}>✓ Zapisz</button>
                    <button onClick={() => setEdytowanyGracz(null)} style={{ padding: "6px 12px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--family-line,#444)", borderRadius: 5, color: "var(--family-muted,#888)", cursor: "pointer", fontSize: 12 }}>Anuluj</button>
                  </div>
                </div>
              </div>
            ) : (
              // TRYB WIDOKU
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", position: "relative", overflow: "hidden" }}>
                <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${(g.obrazenia / max) * 100}%`, background: `${kolor}08`, zIndex: 0 }} />
                <span style={{ fontSize: 13, color: kolor, fontWeight: "bold", width: 24, zIndex: 1 }}>{i + 1}.</span>
                <span style={{ flex: 1, fontSize: 12, color: "var(--family-ink,#ddd)", fontWeight: i < 3 ? "bold" : "normal", zIndex: 1 }}>
                  {aktywnoscDolaczona && g.bylNaWalce != null && (
                    <span title={g.bylNaWalce===true ? "Oznaczona obecność" : g.bylNaWalce==="U"?"Usprawiedliwiony":"Nieobecny"}
                      style={{ marginRight: 4, fontSize: 11 }}>
                      {g.bylNaWalce===true ? "🟢" : g.bylNaWalce==="U"?"⚠️":"🔴"}
                    </span>
                  )}
                  {g.nazwa} {g.sugestiaNicku&&<span style={{color:"#fa0",fontSize:11}}>→ {g.sugestiaNicku} (potwierdź)</span>} <span style={{fontSize:10,color:g.poziomNiepewny||g.poziomAktNiepewny?"#fa0":"var(--family-muted,#888)"}}>L{g.poziom??"?"}{g.poziomAkt&&g.poziomAkt!==g.poziom? " → L"+g.poziomAkt:""}{g.poziomNiepewny||g.poziomAktNiepewny?" ⚠":""}</span><div style={{fontSize:10,color:"var(--family-muted,#999)"}}>{udzialProcent(g.obrazenia||0,total).toFixed(1)}% obrażeń {g.statusAktywnosci&&<span style={{color:g.statusAktywnosci==="mozliwa"?"#0c6":g.statusAktywnosci==="brak_oznak"?"#f55":"var(--family-muted,#888)"}}> · {({mozliwa:"w progu aktywności",brak_oznak:"poza progiem",brak_danych:"brak danych"}[g.statusAktywnosci]||"")} {g.minutTemu!=null?`(${g.minutTemu} min)`:""}</span>}</div>
                </span>
                <span style={{ fontSize: 12, color: "var(--family-tone,#ffd700)", zIndex: 1 }}>🔫 {fmt(g.obrazenia)}</span>
                <span style={{ fontSize: 12, color: "#87CEEB", minWidth: 40, textAlign: "right", zIndex: 1 }}>🛡️ {g.tarcze}</span>
                <button onClick={() => startEdycji(i)} style={{ padding: "2px 7px", background: "var(--family-surface,rgba(255,215,0,0.1))", border: "none", borderRadius: 3, color: "#b8860b", cursor: "pointer", fontSize: 10, zIndex: 1 }}>✏️</button>
                <button onClick={() => usun(i)} style={{ padding: "2px 6px", background: "rgba(255,50,50,0.1)", border: "none", borderRadius: 3, color: "#f5544488", cursor: "pointer", fontSize: 10, zIndex: 1 }}>✕</button>
              </div>
            )}
          </div>
        );
      })}
      <button onClick={dodajGracza} style={{ width: "100%", marginTop: 6, padding: "7px", background: "rgba(255,255,255,0.03)", border: "1px dashed #333", borderRadius: 6, color: "var(--family-muted,#555)", cursor: "pointer", fontSize: 12 }}>
        + Dodaj gracza ręcznie
      </button>
    </div>
  );
}

function BattleDot({color,label}){return <span className="family-battle-dot" role="img" aria-label={label} title={label} style={{background:color}}/>;}
function RankingTabela({ gracze, edytowalne, onChange }) {
  const fmt = (n) => {
    if (n >= 1000000) return (n / 1000000).toFixed(2).replace(".", ",") + "M";
    if (n >= 1000) return (n / 1000).toFixed(2).replace(".", ",") + "k";
    return n==null?"?":n.toString();
  };
  // Sortuj wg obrażeń malejąco
  const posortowani = [...gracze].sort((a, b) => b.obrazenia - a.obrazenia);
  const max = Math.max(1, ...posortowani.map(g => g.obrazenia));
  return (
    <div>
      {posortowani.map((g, i) => {
        const kolor = i === 0 ? "#ffd700" : i === 1 ? "#c0c0c0" : i === 2 ? "#cd7f32" : "#888";
        const obecnosc = g.bylNaWalce;
        return (
          <div key={i} className="family-battle-ranking-row" style={{
            display: "flex", alignItems: "center", gap: 8, padding: "7px 10px",
            background: i < 3 ? `linear-gradient(90deg,${kolor}11,transparent)` : "rgba(255,255,255,0.02)",
            borderLeft: `3px solid ${kolor}`, borderRadius: 6, marginBottom: 4, position: "relative", overflow: "hidden",
          }}>
            <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${(g.obrazenia / max) * 100}%`, background: `${kolor}08`, zIndex: 0 }} />
            <span style={{ fontSize: 13, color: kolor, fontWeight: "bold", width: 24, zIndex: 1 }}>{i + 1}.</span>
            <BattleDot {...wskaznikWalki(g)}/>
            {obecnosc!=null&&["mozliwa","brak_oznak","brak_danych"].includes(g.statusAktywnosci)&&<span className="family-battle-manual" title="Zapisana obecność"><BattleDot {...wskaznikWalki({...g,statusAktywnosci:null})}/></span>}
            <span className="family-battle-player" style={{ flex: 1, fontSize: 12, color: "var(--family-ink,#ddd)", fontWeight: i < 3 ? "bold" : "normal", zIndex: 1 }}>
              {g.nazwa} <span style={{fontSize:10,color:g.poziomNiepewny||g.poziomAktNiepewny?"#fa0":"var(--family-muted,#aaa)"}}>{etykietaPoziomu(g)}</span>
            </span>
            <span style={{ fontSize: 12, color: "var(--family-tone,#ffd700)", minWidth: 70, textAlign: "right", zIndex: 1 }}>🔫 {fmt(g.obrazenia)}</span>
            <span style={{ fontSize: 12, color: "#87CEEB", minWidth: 40, textAlign: "right", zIndex: 1 }}>🛡️ {g.tarcze}</span>
          </div>
        );
      })}
    </div>
  );
}


// Prompt OCR dla screena ligi
function buildLigaPrompt(ileScreenow) {
  const multi = ileScreenow > 1
    ? `Masz ${ileScreenow} screeny połączone pionowo. Każdy gang zwróć TYLKO RAZ.`
    : "Masz jeden screen z rankingiem ligi.";
  return `Odczytaj ranking ligi z gry The Gang. ${multi}

Każdy wiersz zawiera:
- pozycja (#1, #2, #3...)
- nazwa gangu (skopiuj DOKŁADNIE)
- liczba wygranych (ikona korony, np. 5)
- liczba punktów (ikona skrzyżowanych kijów, np. 85)

Zwróć WYŁĄCZNIE JSON (bez markdown):
{"gangi":[{"pozycja":1,"nazwa":"Ludwig Von","wygrane":5,"punkty":85},{"pozycja":3,"nazwa":"Family","wygrane":4,"punkty":70}]}

Nasz gang to "Family". Zwróć wszystkie gangi które widzisz.`;
}

// OCR ligi
async function analyzeLigaImages(files, onProgress) {
  try {
    onProgress?.(`📸 Scalanie ${files.length} screenu ligi...`);
    const base64 = files.length === 1
      ? await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(",")[1]); r.onerror = rej; r.readAsDataURL(files[0]); })
      : await scaleScreenyWalki(files);

    onProgress?.("🤖 Analizuję ranking ligi...");
    for (let proba = 0; proba < 3; proba++) {
      try {
        const response = await wolajGeminiObraz(buildLigaPrompt(files.length), base64);
        if (!response.ok) { nastepnyKlucz(); if (proba < 2) { await new Promise(r => setTimeout(r, 10000)); } continue; }
        const data = await response.json();
        let text = (data.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
        if (text.startsWith("```json")) text = text.slice(7);
        if (text.startsWith("```")) text = text.slice(3);
        if (text.endsWith("```")) text = text.slice(0, -3);
        const parsed = JSON.parse(text.trim());
        nastepnyKlucz();
        return { sukces: true, gangi: parsed.gangi || [] };
      } catch (e) {
        nastepnyKlucz();
        if (proba < 2) { onProgress?.(`Błąd — próba ${proba + 2}/3...`); await new Promise(r => setTimeout(r, 10000)); }
      }
    }
    return { sukces: false, blad: "Nie udało się po 3 próbach", gangi: [] };
  } catch (e) {
    return { sukces: false, blad: e.message, gangi: [] };
  }
}

function LigaView({ isAdmin, walki, zapiszWalki }) {
  const [tryb, setTryb] = useState("historia"); // historia / ocr
  const [pliki, setPliki] = useState([]);
  const [analizujac, setAnalizujac] = useState(false);
  const [progress, setProgress] = useState("");
  const [wyniki, setWyniki] = useState(null);
  const [nazwaLigi, setNazwaLigi] = useState("");
  const [sezonLigi, setSezonLigi] = useState("");

  const analizujLige = async () => {
    if (pliki.length === 0) return;
    setAnalizujac(true);
    setProgress("");
    const wynik = await analyzeLigaImages(pliki, setProgress);
    if (wynik.sukces) setWyniki(wynik.gangi);
    setAnalizujac(false);
  };

  const zapiszLige = async () => {
    if (!wyniki || !nazwaLigi.trim()) { alert("Wpisz nazwę/sezon ligi!"); return; }
    const snapshot = {
      id: Date.now(),
      nazwa: nazwaLigi.trim(),
      sezon: sezonLigi.trim(),
      data: new Date().toISOString(),
      gangi: wyniki,
    };
    const aktWalki = walki.map((w, i) => {
      if (i !== 0) return w;
      const snapshots = w.ligSnapshots || [];
      return { ...w, ligSnapshots: [...snapshots, snapshot] };
    });
    await zapiszWalki(aktWalki.length > 0 ? aktWalki : walki);
    alert(`✅ Zapisano ranking ligi "${nazwaLigi.trim()}"`);
    setWyniki(null);
    setNazwaLigi("");
    setPliki([]);
    setTryb("historia");
  };

  // Zbierz wszystkie snapshoty lig z walk
  const wszystkieSnapshoty = [];
  (walki || []).forEach(w => {
    if (w.ligSnapshots) wszystkieSnapshoty.push(...w.ligSnapshots);
  });
  wszystkieSnapshoty.sort((a, b) => new Date(b.data) - new Date(a.data));

  const naszGang = (gangi) => gangi.find(g => g.nazwa.toLowerCase().includes("family"));
  const fmt = (g) => g ? `#${g.pozycja} · 🏆${g.wygrane} · ⚔️${g.punkty}` : "—";

  return (
    <div>
      <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
        {[{ id: "historia", label: "📊 Historia ligi" }, ...(isAdmin ? [{ id: "ocr", label: "📸 Wgraj ranking" }] : [])].map(t => (
          <button key={t.id} onClick={() => setTryb(t.id)} style={{
            padding: "7px 14px", borderRadius: 7, cursor: "pointer", fontSize: 12, fontWeight: tryb === t.id ? "bold" : "normal",
            background: tryb === t.id ? "var(--btn,linear-gradient(135deg,#b8860b,#ffd700))" : "rgba(255,255,255,0.05)",
            border: tryb === t.id ? "none" : "1px solid var(--family-line,#2a2a3a)",
            color: tryb === t.id ? "var(--btn-text,#000)" : "var(--family-muted,#888)",
          }}>{t.label}</button>
        ))}
      </div>

      {/* OCR */}
      {tryb === "ocr" && isAdmin && (
        <div>
          <div style={{ fontSize: 11, color: "var(--family-muted,#555)", marginBottom: 10 }}>
            Wgraj screeny z rankingu ligi (scalone automatycznie). Gemini odczyta pozycje, wygrane i punkty wszystkich gangów.
          </div>
          <input type="file" accept="image/*" multiple onChange={e => setPliki(Array.from(e.target.files || []))}
            style={{ width: "100%", padding: 8, background: "var(--family-surface,#12122a)", border: "1px solid var(--family-line,#333)", borderRadius: 6, color: "#fff", fontSize: 12, marginBottom: 8 }} />
          {pliki.length > 0 && <div style={{ fontSize: 11, color: "var(--family-tone,#ffd700)", marginBottom: 8 }}>Wybrano {pliki.length} {pliki.length === 1 ? "plik" : "pliki"}</div>}
          <button onClick={analizujLige} disabled={pliki.length === 0 || analizujac} style={{
            width: "100%", padding: 10, borderRadius: 8, border: "none", fontSize: 13, fontWeight: "bold", cursor: pliki.length === 0 || analizujac ? "not-allowed" : "pointer",
            background: pliki.length === 0 || analizujac ? "rgba(255,255,255,0.05)" : "var(--btn,linear-gradient(135deg,#b8860b,#ffd700))",
            color: pliki.length === 0 || analizujac ? "var(--family-muted,#555)" : "var(--btn-text,#000)",
          }}>{analizujac ? "⏳ Analizuję..." : "🤖 Analizuj ranking ligi"}</button>
          {progress && <div style={{ fontSize: 11, color: "var(--family-tone,#ffd700)", marginTop: 6, textAlign: "center" }}>{progress}</div>}

          {wyniki && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 12, color: "var(--family-muted,#aaa)", marginBottom: 8 }}>
                Odczytano <strong style={{ color: "var(--family-tone,#ffd700)" }}>{wyniki.length}</strong> gangów
                {naszGang(wyniki) && <span style={{ color: "#0c6", marginLeft: 8 }}>· Family: {fmt(naszGang(wyniki))}</span>}
              </div>
              {/* Tabela */}
              <div style={{ marginBottom: 12 }}>
                {wyniki.map((g, i) => {
                  const jestNasz = g.nazwa.toLowerCase().includes("family");
                  return (
                    <div key={i} style={{
                      display: "flex", gap: 8, alignItems: "center", padding: "6px 10px", marginBottom: 3, borderRadius: 6,
                      background: jestNasz ? "var(--family-surface,rgba(255,215,0,0.08))" : "rgba(255,255,255,0.02)",
                      border: `1px solid ${jestNasz ? "#ffd70033" : "#2a2a3a"}`,
                    }}>
                      <span style={{ fontSize: 12, color: g.pozycja <= 3 ? "#ffd700" : "var(--family-muted,#666)", width: 28, fontWeight: "bold" }}>#{g.pozycja}</span>
                      <span style={{ flex: 1, fontSize: 11, color: jestNasz ? "#ffd700" : "var(--family-ink,#ddd)" }}>{g.nazwa}</span>
                      <span style={{ fontSize: 11, color: "#fa0" }}>🏆{g.wygrane}</span>
                      <span style={{ fontSize: 11, color: "#87CEEB" }}>⚔️{g.punkty}</span>
                    </div>
                  );
                })}
              </div>
              {/* Zapis */}
              <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                <input type="text" value={nazwaLigi} onChange={e => setNazwaLigi(e.target.value)} placeholder="Nazwa (np. Sezon 51 Mundial)"
                  style={{ flex: 1, padding: "6px 10px", background: "var(--family-surface,#12122a)", border: "1px solid var(--family-line,#444)", borderRadius: 6, color: "#fff", fontSize: 12 }} />
                <input type="text" value={sezonLigi} onChange={e => setSezonLigi(e.target.value)} placeholder="Sezon"
                  style={{ width: 70, padding: "6px 10px", background: "var(--family-surface,#12122a)", border: "1px solid var(--family-line,#444)", borderRadius: 6, color: "#fff", fontSize: 12 }} />
              </div>
              <button onClick={zapiszLige} style={{
                width: "100%", padding: 10, background: "linear-gradient(135deg,#0c6,#0fa)", border: "none", borderRadius: 8,
                color: "#000", fontSize: 13, fontWeight: "bold", cursor: "pointer",
              }}>💾 Zapisz ranking ligi</button>
            </div>
          )}
        </div>
      )}

      {/* Historia */}
      {tryb === "historia" && (
        <div>
          {wszystkieSnapshoty.length === 0 ? (
            <div style={{ textAlign: "center", padding: 40, color: "var(--family-muted,#555)" }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>⚔️</div>
              <div style={{ fontSize: 13 }}>Brak zapisanych rankingów ligi</div>
              <div style={{ fontSize: 11, color: "#444", marginTop: 4 }}>Wgraj screen z rankingu ligi w zakładce "Wgraj ranking"</div>
            </div>
          ) : (
            wszystkieSnapshoty.map(snap => {
              const nasz = naszGang(snap.gangi || []);
              return (
                <div key={snap.id} style={{ background: "rgba(0,0,0,0.25)", border: "1px solid var(--family-line,#2a2a3a)", borderRadius: 8, padding: 12, marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 4 }}>
                    <div>
                      <div style={{ fontWeight: "bold", color: "var(--family-tone,#ffd700)", fontSize: 13 }}>{snap.nazwa}</div>
                      <div style={{ fontSize: 10, color: "var(--family-muted,#555)" }}>{new Date(snap.data).toLocaleDateString("pl-PL")} · {snap.gangi?.length || 0} gangów</div>
                    </div>
                    {nasz && (
                      <div style={{ padding: "4px 10px", background: "var(--family-surface,rgba(255,215,0,0.1))", border: "1px solid var(--family-line,#ffd70033)", borderRadius: 6, fontSize: 11, color: "var(--family-tone,#ffd700)" }}>
                        Family: #{nasz.pozycja} · 🏆{nasz.wygrane} · ⚔️{nasz.punkty}
                      </div>
                    )}
                  </div>
                  <div>
                    {(snap.gangi || []).map((g, i) => {
                      const jestNasz = g.nazwa.toLowerCase().includes("family");
                      return (
                        <div key={i} style={{
                          display: "flex", gap: 8, alignItems: "center", padding: "4px 8px", borderRadius: 4,
                          background: jestNasz ? "var(--family-surface,rgba(255,215,0,0.06))" : "transparent",
                        }}>
                          <span style={{ fontSize: 11, color: g.pozycja <= 3 ? "#ffd700" : "var(--family-muted,#555)", width: 24 }}>#{g.pozycja}</span>
                          <span style={{ flex: 1, fontSize: 11, color: jestNasz ? "#ffd700" : "var(--family-muted,#888)" }}>{g.nazwa}</span>
                          <span style={{ fontSize: 10, color: "#fa0" }}>🏆{g.wygrane}</span>
                          <span style={{ fontSize: 10, color: "#87CEEB" }}>⚔️{g.punkty}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

function HistoriaWalk({ walki, usunWalke, isAdmin, zapiszWalki, attendanceQueue, initialBattleId, identityVisual, identityLab }) {
  const attendance=useAttendanceView(attendanceQueue);
  const [rozwiniete, setRozwiniete] = useState(()=>isAdmin&&walki.some(w=>w.id===initialBattleId)?initialBattleId:null);
  const [trybEdycji, setTrybEdycji] = useState(null); // id walki w trybie edycji obecności
  const [trybEdycjiLvl, setTrybEdycjiLvl] = useState(null); // id walki w trybie edycji lvl
  const [edytowaneLvl, setEdytowaneLvl] = useState({}); // {nazwa: lvl}

  const otworzyjedycjeLvl = (walka) => {
    if (!isAdmin) return;
    const init = {};
    walka.gracze.forEach(g => { const zrodlo=g.poziomAkt!=null?"aktywnosc":"ranking";init[g.nazwa]={zrodlo,wartosc:String((zrodlo==="aktywnosc"?g.poziomAkt:g.poziom)||""),potwierdzony:false}; });
    setEdytowaneLvl(init);
    setTrybEdycjiLvl(walka.id);
    setRozwiniete(walka.id);
  };

  const zapiszLvl = async (walkaId) => {
    if (!isAdmin) return;
    const noweWalki = walki.map(w => {
      if (w.id !== walkaId) return w;
      return {
        ...w,
        gracze: w.gracze.map(g => poprawPoziomHistoryczny(g,edytowaneLvl[g.nazwa]))
      };
    });
    const selected=Object.values(edytowaneLvl).filter(e=>e.potwierdzony);
    if(!selected.length){alert("Zaznacz poziomy sprawdzone na screenie.");return;}
    if(selected.some(e=>!poziomLiczba(e.wartosc))){alert("Sprawdź poprawność zaznaczonych poziomów.");return;}
    try{await zapiszWalki(noweWalki);setTrybEdycjiLvl(null);}catch(e){/* wrapper reports failure */}
  };

  const toggleWazna = async (walkaId) => {
    if (!isAdmin) return;
    const noweWalki = walki.map(w => w.id === walkaId ? { ...w, wazna: !w.wazna } : w);
    await zapiszWalki(noweWalki);
  };

  const toggleObecnosc = (walkaId, graczNazwa) => {
    if(!isAdmin||!attendanceQueue)return;
    if(!attendanceQueue.toggle(walkaId,graczNazwa))alert("Nie można zmienić obecności. Sprawdź stan zapisu i aktualne dane.");
  };

  if (walki.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: 40, color: "var(--family-muted,#666)" }}>
        <div style={{ fontSize: 32, marginBottom: 8 }}>🎯</div>
        <div style={{ fontSize: 13 }}>Brak zapisanych walk</div>
        <div style={{ fontSize: 11, color: "var(--family-muted,#555)", marginTop: 4 }}>Wgraj screen z pierwszej walki w zakładce "Wgraj walkę"</div>
      </div>
    );
  }

  const sorted = [...walki].sort((a, b) => new Date(b.data) - new Date(a.data));

  return (
    <div>
      <div style={{ fontSize: 12, color: "var(--family-muted,#aaa)", marginBottom: 10 }}>Zapisano <strong style={{ color: "var(--family-tone,#ffd700)" }}>{walki.length}</strong> walk</div>
      {sorted.map(w => {
        const bylaNaWalce = w.gracze.filter(g => g.bylNaWalce === true).length;
        const czasowa=aktywnoscDane(w.gracze);
        const naglowek=naglowekWalki(w.nazwa);

        const niebylo = w.gracze.filter(g => g.bylNaWalce === false).length;
        const usprawiedliwieni = w.gracze.filter(g => g.bylNaWalce === "U").length;
        const maObecnosc = w.gracze.some(g => g.bylNaWalce != null || g.bylNaWalce === false);
        const isWygrana = w.wygrana === true;
        const isPrzegrana = w.wygrana === false;

        // Top 3 gracze wg obrażeń
        const top3 = [...w.gracze]
          .filter(g => (g.obrazenia || 0) > 0)
          .sort((a, b) => (b.obrazenia || 0) - (a.obrazenia || 0))
          .slice(0, 3);

        const identity=rozwiniete===w.id?identityVisual?.battle(w,walki):null;
        const historicalReview=rozwiniete===w.id&&isAdmin&&identityLab?.ready===true&&identityLab.data?.walki===walki&&typeof identityLab.reviewHistory==="function"&&trybEdycji!==w.id&&trybEdycjiLvl!==w.id&&!attendance.error&&!attendance.overlay.size?prepareLabHistoricalReview(identityLab.data,w,true):null;
        // Pasek postępu — nasza suma vs suma top3 przeciwników (szacunek)
        const naszeObr = w.gracze.reduce((s, g) => s + (g.obrazenia || 0), 0);

        return (
          <div key={w.id} className={"family-battle "+(isWygrana?"family-battle-win":isPrzegrana?"family-battle-loss":"family-battle-neutral")+(w.wazna?" family-battle-important":"")} style={{
            background: isWygrana
              ? "linear-gradient(180deg,rgba(0,200,100,0.06),rgba(0,0,0,0.25))"
              : isPrzegrana
              ? "linear-gradient(180deg,rgba(255,50,50,0.06),rgba(0,0,0,0.25))"
              : "rgba(0,0,0,0.25)",
            "--battle-art": `url("${GANG_ART_PATH+tloWalki(w.wygrana,w.wazna)}")`,
            border: `1px solid ${w.wazna ? "#d5ad58" : isWygrana ? "#3d7959" : isPrzegrana ? "#a33b2c" : "#555"}`,
            borderRadius: 10, marginBottom: 10, overflow: "hidden",
          }}>
            <div className="family-battle-header">
              <div className="family-battle-result">
                <strong style={{color:isWygrana?"#20e66b":isPrzegrana?"#ff6262":"var(--family-ink,#ddd)"}}>{isWygrana?"🏆 WYGRANA":isPrzegrana?"💀 PRZEGRANA":"⬜ WALKA"}</strong>
                {isAdmin?<button className="family-battle-star" onClick={()=>toggleWazna(w.id)} title={w.wazna?"Odznacz jako ważną":"Oznacz jako ważną walkę"} aria-label={w.wazna?"Odznacz jako ważną":"Oznacz jako ważną walkę"}>{w.wazna?"⭐":"☆"}</button>:w.wazna?<span>⭐</span>:null}
                {naglowek.numer!==null&&<span className="family-battle-number">Walka #{naglowek.numer}</span>}
              </div>
              <div className="family-battle-match">
                <div className="family-battle-duel">
                  <BattleArtwork file="family.webp" fallback="♛"/>
                  <div className="family-battle-opponent">
                    <div className="family-battle-family-label">FAMILY</div>
                    <strong>{naglowek.przeciwnik?"vs "+naglowek.przeciwnik:"Walka gangów"}</strong>
                    <div className="family-battle-date">{new Date(w.data).toLocaleDateString("pl-PL",{day:"numeric",month:"short",year:"numeric"})}{w.wazna?" · ważna walka":""}</div>
                  </div>
                  <BattleArtwork file={herbPrzeciwnika(naglowek.przeciwnik)} fallback="🛡"/>
                </div>
                <div className="family-battle-damage" style={{color:isWygrana?"#20e66b":isPrzegrana?"#ff6262":"var(--family-ink,#ddd)"}}><strong>{naszeObr.toLocaleString("pl-PL")}</strong><small>łączne obrażenia</small></div>
              </div>
            </div>

            {/* === BODY === */}
            <div style={{ padding: "10px 14px" }}>

              {w.wersjaAktywnosci===2&&<div className="family-battle-activity"><strong>Aktywność:</strong><span><BattleDot color="#37bd41" label="W progu aktywności"/>{czasowa.mozliwa}</span><span><BattleDot color="#f44" label="Poza progiem aktywności"/>{czasowa.brak_oznak}</span><span><BattleDot color="#aaa" label="Brak danych"/>{czasowa.brak_danych}</span><small className="family-battle-legend">w progu / poza progiem / brak danych</small></div>}
              {/* Uczestnictwo */}
              {maObecnosc && (
                <div style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--family-muted,#555)", marginBottom: 4 }}>
                    <span style={{fontWeight:700,color:"#bbb"}}>Obecność</span>
                    <span style={{ color: bylaNaWalce >= w.gracze.length * 0.75 ? "#0c6" : "#fa0" }}>
                      <BattleDot color="#37bd41" label="Był"/>{bylaNaWalce} / {w.gracze.length} 👥
                      {usprawiedliwieni > 0 && <span style={{ color: "#fa0", marginLeft: 4 }}>({usprawiedliwieni} usprawiedl.)</span>}
                      {niebylo > 0 && <span style={{ color: "#f55", marginLeft: 4 }}><BattleDot color="#f44" label="Nie był"/>{niebylo} nieob.</span>}
                    </span>
                  </div>
                  <div style={{ height: 5, borderRadius: 3, background: "var(--family-surface,#1a1a2e)", overflow: "hidden" }}>
                    <div style={{
                      height: "100%", borderRadius: 3,
                      width: `${Math.round(bylaNaWalce / w.gracze.length * 100)}%`,
                      background: bylaNaWalce >= w.gracze.length * 0.75
                        ? "linear-gradient(90deg,#0c6,#0fa)"
                        : "linear-gradient(90deg,#fa0,#f80)",
                    }}/>
                  </div>
                </div>
              )}

              <WarMvpCard winner={identity?.winner}/>
              {/* Top 3 gracze */}
              {top3.length > 0 && (
                <div style={{ marginBottom: 10 }}>
                  <div className="family-battle-podium-title">Top gracze · Elita FAMILY</div>
                  <div className="family-battle-podium">
                    {top3.map((g, i) => (
                      <div key={g.nazwa} className="family-battle-medal" data-rank={i+1} style={{
                        flex: 1, padding: "6px 8px", borderRadius: 8, textAlign: "center",
                        background: i === 0 ? "var(--family-surface,rgba(255,215,0,0.1))" : i === 1 ? "rgba(192,192,192,0.08)" : "rgba(205,127,50,0.08)",
                        border: `1px solid ${i === 0 ? "#ffd70033" : i === 1 ? "#aaa3" : "#cd7f3233"}`,
                      }}>
                        <WarIdentityEmblem kind="podium" asset={identity?.row(g)?.emblem} fallback={<BattleArtwork file={"medal-"+(i+1)+".webp"} fallback={i===0?"🥇":i===1?"🥈":"🥉"} kind="medal"/>}/><div className="family-battle-rank">{i+1}. miejsce</div>
                        <div className="family-battle-podium-name" style={{ fontSize: 11, color: "var(--accent)", fontWeight: "bold", marginTop: 2 }}>
                          {g.nazwa.replace(/™FAM™|fAM™|FAM™/gi, "").trim()}
                        </div>
                        <div style={{ fontSize: 12, color: "#ccc", marginTop: 1 }}>{(g.obrazenia || 0).toLocaleString("pl-PL")}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <WarRoastReport battle={w}/>

              {/* Akcje admina */}
              {isAdmin && (
                <div className="family-battle-actions">
                  <button onClick={() => {
                    const noweWalki = walki.map(nw => nw.id === w.id
                      ? { ...nw, wygrana: nw.wygrana === true ? false : nw.wygrana === false ? null : true }
                      : nw);
                    zapiszWalki(noweWalki);
                  }} style={{
                    padding: "5px 10px", borderRadius: 6, fontSize: 10, cursor: "pointer",
                    background: "rgba(255,255,255,0.04)", border: "1px solid var(--family-line,#333)", color: "var(--family-muted,#999)",
                  }}>🔄 Wynik</button>
                  <button onClick={() => otworzyjedycjeLvl(w)} style={{
                    padding: "5px 10px", borderRadius: 6, fontSize: 10, cursor: "pointer",
                    background: trybEdycjiLvl === w.id ? "rgba(100,200,255,0.12)" : "rgba(255,255,255,0.04)",
                    border: `1px solid ${trybEdycjiLvl === w.id ? "#64c8ff44" : "#333"}`, color: trybEdycjiLvl === w.id ? "#64c8ff" : "var(--family-muted,#999)",
                  }}>⚡ Lvl</button>
                  <button onClick={() => setTrybEdycji(trybEdycji === w.id ? null : w.id)} style={{
                    padding: "5px 10px", borderRadius: 6, fontSize: 10, cursor: "pointer",
                    background: trybEdycji === w.id ? "rgba(100,150,255,0.12)" : "rgba(255,255,255,0.04)",
                    border: `1px solid ${trybEdycji === w.id ? "#6496ff44" : "#333"}`, color: trybEdycji === w.id ? "#6496ff" : "var(--family-muted,#999)",
                  }}>👥 Obecność</button>
                  <button aria-label="Usuń walkę" onClick={() => usunWalke(w.id)} style={{
                    padding: "5px 10px", borderRadius: 6, fontSize: 10, cursor: "pointer",
                    background: "rgba(255,50,50,0.06)", border: "1px solid #f5544433", color: "#f55", marginLeft: "auto",
                  }}>🗑</button>
                </div>
              )}

            {/* Edycja lvl */}
            {isAdmin && trybEdycjiLvl === w.id && (
              <div style={{ marginTop: 10, padding: 10, background: "rgba(100,200,255,0.06)", border: "1px solid #64c8ff22", borderRadius: 6 }}>
                <div style={{ fontSize: 11, color: "#64c8ff", marginBottom: 8, fontWeight: "bold" }}>
                  ⚡ Edycja poziomów — zapisywane są tylko zaznaczone, sprawdzone wartości
                </div>
                <div className="family-battle-level-grid">
                  {[...w.gracze].sort((a,b)=>a.nazwa.localeCompare(b.nazwa)).map(g => (
                    <div key={g.nazwa} className="family-battle-level-row">
                      <span className="family-battle-level-name" style={{ fontSize: 11, color: "var(--family-muted,#aaa)", flex: 1 }}>
                        {g.nazwa.replace(/™FAM™|fAM™|FAM™/g, "")}
                      </span>
                      <input
                        type="number"
                        value={edytowaneLvl[g.nazwa]?.wartosc || ""}
                        onChange={e => setEdytowaneLvl(prev => ({ ...prev, [g.nazwa]: {...prev[g.nazwa],wartosc:e.target.value,potwierdzony:false} }))}
                        placeholder="lvl"
                        style={{ width: 65, padding: "3px 6px", background: "var(--family-surface,#12122a)", border: "1px solid #64c8ff44", borderRadius: 4, color: "#64c8ff", fontSize: 12, textAlign: "center" }}
                      />
                      <select aria-label={"Źródło poziomu "+g.nazwa} value={edytowaneLvl[g.nazwa]?.zrodlo||"ranking"} onChange={e=>{const zrodlo=e.target.value;setEdytowaneLvl(prev=>({...prev,[g.nazwa]:{zrodlo,wartosc:String((zrodlo==="ranking"?g.poziom:g.poziomAkt)||""),potwierdzony:false}}));}}><option value="ranking">Ranking</option><option value="aktywnosc">Aktywność</option></select>
                      <input type="checkbox" aria-label={"Sprawdzono poziom "+g.nazwa} checked={!!edytowaneLvl[g.nazwa]?.potwierdzony} onChange={e=>setEdytowaneLvl(prev=>({...prev,[g.nazwa]:{...prev[g.nazwa],potwierdzony:e.target.checked}}))}/>
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button onClick={() => zapiszLvl(w.id)} style={{
                    flex: 1, padding: "6px", background: "rgba(100,200,255,0.15)",
                    border: "1px solid #64c8ff44", borderRadius: 5,
                    color: "#64c8ff", cursor: "pointer", fontWeight: "bold", fontSize: 12,
                  }}>✓ Zapisz poziomy</button>
                  <button onClick={() => setTrybEdycjiLvl(null)} style={{
                    padding: "6px 12px", background: "rgba(255,255,255,0.05)",
                    border: "1px solid var(--family-line,#444)", borderRadius: 5, color: "var(--family-muted,#888)", cursor: "pointer", fontSize: 12,
                  }}>Anuluj</button>
                </div>
              </div>
            )}

            {/* Independent time-based activity and manually confirmed attendance. */}
            {isAdmin && trybEdycji === w.id && (
              <div className="family-attendance-editor" style={{marginTop:10,padding:10,background:"rgba(100,150,255,0.06)",border:"1px solid #6496ff33",borderRadius:8,minWidth:0}}>
                <div style={{fontSize:12,color:"#8eb5ff",marginBottom:8,fontWeight:"bold"}}>👥 Edycja obecności</div>
                <div style={{fontSize:11,color:"#c4cbd7",lineHeight:1.55,marginBottom:10}}>Lewa kropka — aktywność ze screena (zielona: w progu, czerwona: poza progiem, szara: brak danych). Prawa kropka — zapisana obecność (automatyczna lub ręcznie zmieniona). Kliknij gracza, aby zmienić tylko obecność.</div>
                <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,130px),1fr))",gap:6}}>
                  {[...w.gracze].sort((a,b)=>a.nazwa.localeCompare(b.nazwa)).map(g=>{
                    const activity=wskaznikWalki({...g,statusAktywnosci:["mozliwa","brak_oznak"].includes(g.statusAktywnosci)?g.statusAktywnosci:"brak_danych"});
                    const pending=attendance.overlay.get(attendanceKey(w.id,g.nazwa));
                    const manual=wskaznikWalki({...g,bylNaWalce:pending?pending.value:g.bylNaWalce,statusAktywnosci:null});
                    return <button type="button" key={g.nazwa} className="family-attendance-player" data-attendance-pending={pending?"true":undefined} aria-busy={!!pending} title={pending?(attendance.error?"Niezatwierdzona obecność":"Zapis lub synchronizacja w toku"):undefined} disabled={!attendanceQueue||!!attendance.error} aria-label={g.nazwa+" · "+activity.label+" · "+manual.label} onClick={()=>toggleObecnosc(w.id,g.nazwa)} style={{display:"grid",gridTemplateColumns:"16px minmax(0,1fr) 16px",alignItems:"center",gap:5,minWidth:0,minHeight:44,padding:"6px 8px",boxSizing:"border-box",borderRadius:8,background:"#151c28",border:"1px solid "+activity.color,color:"#e5e8ef",fontSize:12,textAlign:"left",cursor:"pointer"}}>
                      <span className="family-attendance-activity"><BattleDot {...activity}/></span>
                      <span style={{minWidth:0,overflowWrap:"anywhere"}}>{g.nazwa}</span>
                      <span className="family-attendance-manual" style={{display:"grid",placeItems:"center",border:pending?"2px dashed "+(attendance.error?"#f99":"#8eb5ff"):"1px solid #b5bdcc",borderRadius:"50%",width:16,height:16,boxSizing:"border-box"}}><span role="img" aria-label={manual.label} title={manual.label} style={{width:10,height:10,borderRadius:"50%",background:manual.color}}/></span>
                    </button>;
                  })}
                </div>
                <div style={{fontSize:11,color:"#c4cbd7",marginTop:10,lineHeight:1.5}}>Obecność: ⚪ nieznana → 🟢 był → 🔴 nie był → 🟡 usprawiedliwiony → ⚪. Zmiany zapisują się automatycznie.</div>
              </div>
            )}

            <button type="button" className="family-battle-details-toggle" aria-expanded={rozwiniete === w.id} onClick={() => setRozwiniete(current => current === w.id ? null : w.id)}>
              <span>{rozwiniete === w.id ? "Zwiń szczegóły walki" : "Pokaż szczegóły walki"}</span>
              <span aria-hidden="true">{rozwiniete === w.id ? "▴" : "▾"}</span>
            </button>
            {rozwiniete === w.id && (
              <div className="family-battle-details" style={{ marginTop: 12 }}>
                {w.wersjaAktywnosci===2&&<div className="family-battle-legend">Aktywność czasowa: zielona — w progu, czerwona — poza progiem, szara — brak danych. {w.opoznienieAktywnosci!=null?`Próg ${30+w.opoznienieAktywnosci} min.`:""} Zapisana obecność jest oznaczona osobno.</div>}
                <RankingTabela gracze={w.gracze} edytowalne={false} />
                {historicalReview&&<HistoricalIdentityReview key={historicalReview.key} review={historicalReview} onSave={confirmation=>withProtectedOperation(()=>identityLab.reviewHistory(w,confirmation))}/>}

              </div>
            )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Liczy statystyki sezonu z wszystkich walk
function ArchiwumSezonow({ archiwum }) {
  const [wybranyIdx, setWybranyIdx] = useState(0);
  const posortowane = archiveChronology(archiwum);
  const sezon = posortowane[wybranyIdx] || posortowane[0];
  const podsumowanie = useMemo(() => sezon ? obliczPodsumowanieSezonu(sezon.walki || [], null) : null,[sezon]);

  if (!archiwum.length) return null;


  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: "bold", color: "var(--family-tone,#ffd700)", marginBottom: 10 }}>
        📚 Poprzednie sezony ({archiwum.length})
      </div>

      {/* Wybór sezonu */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
        {posortowane.map((s, i) => (
          <button key={i} onClick={() => setWybranyIdx(i)} style={{
            padding: "6px 12px", borderRadius: 8, cursor: "pointer", fontSize: 12,
            background: wybranyIdx === i ? "var(--btn,linear-gradient(135deg,#b8860b,#ffd700))" : "rgba(255,255,255,0.05)",
            border: wybranyIdx === i ? "none" : "1px solid var(--family-line,#2a2a3a)",
            color: wybranyIdx === i ? "var(--btn-text,#000)" : "var(--family-muted,#888)",
            fontWeight: wybranyIdx === i ? "bold" : "normal",
          }}>
            📅 {s.sezon} ({(s.walki || []).length} walk)
          </button>
        ))}
      </div>

      {/* Podsumowanie wybranego sezonu */}
      {podsumowanie && (
        <div>
          <div style={{ fontSize: 12, color: "var(--family-muted,#888)", marginBottom: 10, padding: "6px 12px", background: "var(--family-surface,rgba(255,215,0,0.05))", border: "1px solid var(--family-line,#ffd70022)", borderRadius: 6 }}>
            📅 Sezon: <strong style={{ color: "var(--family-tone,#ffd700)" }}>{sezon?.sezon}</strong> · {(sezon?.walki || []).length} walk
          </div>
          <SeasonStrategyControl state={sezon.warStrategyV1} ready={true}/>
          <PodsumowanieSezonu
            podsumowanie={podsumowanie}
            zapiszWalki={null}
            walki={sezon?.walki || []}
            readonly={true}
            previousSeason={posortowane[posortowane.indexOf(sezon)+1]}
            seasonCaption={sezon.sezon}
          />
        </div>
      )}
    </div>
  );
}

function obliczOdznaki(wszyscy, walki, lacznaWalka) {
  if (!wszyscy || wszyscy.length === 0) return {};
  const odznaki = Object.create(null); // {nazwa: [{ikona, tytul, opis}]}

  const dodaj = (nazwa, ikona, tytul, opis) => {
    if (!odznaki[nazwa]) odznaki[nazwa] = [];
    odznaki[nazwa].push({ ikona, tytul, opis });
  };

  walki = uporzadkujWalki(walki);
  const sortObr = [...wszyscy].sort((a, b) => b.obrazeniaLacznie - a.obrazeniaLacznie);
  const srednia = wszyscy.reduce((s, g) => s + g.obrazeniaLacznie, 0) / Math.max(wszyscy.length, 1);

  wszyscy.forEach((g, idx) => {
    const poz = sortObr.findIndex(x => x.nazwa === g.nazwa) + 1;
    const fr=frekwencjaDane(g,lacznaWalka),frekw=fr.procent;

    // 👑 Król sezonu
    if (poz === 1) dodaj(g.nazwa, "👑", "Król sezonu", "Najwięcej obrażeń w całym sezonie. Gang kłania się w pas. Lub udaje że kłania.");

    // Podium
    if (poz === 2) dodaj(g.nazwa, "🥈", "Wicemistrz", "Drugie miejsce. Tak blisko tronu. Tak daleko od niego.");
    if (poz === 3) dodaj(g.nazwa, "🥉", "Brązowy wojownik", "Trzecia pozycja. Podium jest podium. Nikt nie mówi że to złote.");
    if (poz <= 5 && poz > 3) dodaj(g.nazwa, "⚔️", "Walczący dla gangu", `Top ${poz} w rankingu. Solidnie. Bez fajerwerków, ale solidnie.`);

    // 🎯 Niezawodny — 100% frekwencja (min 2 walki)
    if (frekw === 100 && fr.byl===lacznaWalka && lacznaWalka >= 2) dodaj(g.nazwa, "🎯", "Niezawodny", "Był na każdej walce sezonu. Albo nie ma życia poza gangiem, albo życie poza gangiem jest gorsze. Nie pytamy.");

    // 💀 Duch — mniej niż 30% frekwencja
    if (frekw!==null && frekw < 30 && fr.brak===0 && fr.znane>=3) dodaj(g.nazwa, "💀", "Duch gangu", `${frekw}% frekwencja. Oficjalnie jest w gangu. Nieoficjalnie — legenda miejska.`);

    // 🛡️ Tarcza — najwięcej tarcz
    const maxTarcze = Math.max(...wszyscy.map(x => x.tarczeLacznie));
    if (g.tarczeLacznie === maxTarcze && maxTarcze > 0) dodaj(g.nazwa, "🛡️", "Mur obronny", `${g.tarczeLacznie} tarcz w sezonie. Stał jak ściana. Dosłownie.`);

    // 🪱 Pasożyt eventu — wysoki lvl, niskie obrażenia
    const histLvl = g.historiaPoziomow || [];
    if (g.levelStats?.verified && histLvl.length >= 2) {
      const przyrost = g.levelStats.delta;
      const medianLvl = [...wszyscy]
        .map(x => x.levelStats?.verified?x.levelStats.last:0)
        .filter(l=>l>0).sort((a,b)=>a-b);
      const median = medianLvl[Math.floor(medianLvl.length/2)] || 0;
      const lvlAkt = histLvl[histLvl.length-1].poziom;
      if (g.uczestnictwa>=Math.max(4,Math.ceil(lacznaWalka*.6)) && przyrost >= 10 && g.obrazeniaLacznie < srednia * 0.4 && lvlAkt > median)
        dodaj(g.nazwa, "🪱", "Pasożyt eventu", `+${przyrost} lvl w sezonie, ale tylko ${Math.round(g.obrazeniaLacznie/1000)}k obrażeń. Niski wkład względem przyrostu poziomu; nie dowodzi motywacji.`);
    }

    // 🧊 Zimna krew — najmniej obrażeń wśród aktywnych
    const aktywni = wszyscy.filter(x => x.uczestnictwa > 0);
    const minObr = Math.min(...aktywni.map(x => x.obrazeniaLacznie));
    if (g.obrazeniaLacznie === minObr && g.uczestnictwa >= Math.max(3,Math.ceil(lacznaWalka*.6)) && aktywni.length > 1)
      dodaj(g.nazwa, "🧊", "Zimna krew", `${Math.round(g.obrazeniaLacznie/1000)}k obrażeń — najmniej w gangu. Może oszczędzał amunicję. Na pewno.`);

    // 💥 Berserker — rekord obrażeń w jednej walce
    const maxJednWalka = Math.max(...(g.historiaObr||[]).map(h => h.obr), 0);
    const maxGangowy = Math.max(...wszyscy.map(x => Math.max(...(x.historiaObr||[{obr:0}]).map(h => h.obr), 0)));
    if (maxJednWalka > 0 && maxJednWalka === maxGangowy)
      dodaj(g.nazwa, "💥", "Berserker", `${formatLiczby(maxJednWalka)} obrażeń w jednej walce. Rekord gangu. Coś musiało go wkurzyć.`);

    // ⚠️ Usprawiedliwiony
    const ileUsp = (walki || []).reduce((s, w) => {
      const gracz = w.gracze.find(x => x.nazwa === g.nazwa);
      return s + (gracz?.bylNaWalce === "U" ? 1 : 0);
    }, 0);
    if (ileUsp > 0) dodaj(g.nazwa, "⚠️", "Z powodem nieobecny", `${ileUsp}x usprawiedliwiony. Gang zrozumiał. Tym razem.`);
  });

  // 🚀 Rakieta i 📉 Kamień — na podstawie pozycji w końcowym rankingu sezonu (łączne obrażenia)
  // Porównujemy pozycję w 1. połowie sezonu vs 2. połowie
  if (walki && walki.length >= 4) {
    const walkiSort = [...walki].sort((a,b) => new Date(a.data)-new Date(b.data));
    const pol = Math.floor(walkiSort.length / 2);
    const pierwszaPol = walkiSort.slice(0, pol);
    const drugaPol = walkiSort.slice(pol);

    // Ranking łącznych obrażeń per gracz w każdej połowie
    const obliczRanking = (walkiArr) => {
      const suma = {};
      walkiArr.forEach(w => w.gracze.forEach(g => {
        suma[g.nazwa] = (suma[g.nazwa] || 0) + g.obrazenia;
      }));
      return Object.entries(suma)
        .sort((a,b) => b[1]-a[1])
        .map(([nazwa], i) => ({ nazwa, poz: i+1 }));
    };

    const rank1 = obliczRanking(pierwszaPol);
    const rank2 = obliczRanking(drugaPol);

    const zmiany = [];
    rank2.forEach(r2 => {
      const r1 = rank1.find(x => x.nazwa === r2.nazwa);
      if (!r1) return;
      const zmiana = r1.poz - r2.poz; // + = awans w 2. połowie
      zmiany.push({ nazwa: r2.nazwa, zmiana, poz1: r1.poz, poz2: r2.poz });
    });

    const najAwans = zmiany.sort((a,b) => b.zmiana-a.zmiana)[0];
    const najSpadek = zmiany.sort((a,b) => a.zmiana-b.zmiana)[0];

    if (najAwans && najAwans.zmiana >= 2)
      dodaj(najAwans.nazwa, "🚀", "Gracz drugiej połowy",
        `Awans z #${najAwans.poz1} na #${najAwans.poz2} w rankingu między 1. a 2. połową sezonu. Rozgrzewał się wolno.`);
    if (najSpadek && najSpadek.zmiana <= -2)
      dodaj(najSpadek.nazwa, "📉", "Wypalony na finiszu",
        `Spadek z #${najSpadek.poz1} na #${najSpadek.poz2} między 1. a 2. połową sezonu. Zaczął mocno, skończył słabiej.`);
  }

  return odznaki;
}

function obliczPodsumowanieSezonu(walki, czlonkowie,{ready=true,now=Date.now(),statistics}={}) {
  const snapshot=resolveWarStatistics(statistics,{walki,roster:czlonkowie,ready,now});
  walki=snapshot.rows;
  if (walki.length === 0) return null;
  const wszyscy=snapshot.wszyscy;
  const lacznaWalka = walki.length;
  const ciekawostki = [];

  // 1. Król obrażeń
  if (wszyscy[0]) {
    ciekawostki.push({ ikona: "👑", tytul: "Król obrażeń", opis: `${wszyscy[0].nazwa} — ${formatLiczby(wszyscy[0].obrazeniaLacznie)} łącznych obrażeń (śr. ${formatLiczby(Math.round(wszyscy[0].obrazeniaLacznie / wszyscy[0].uczestnictwa))} na walkę)` });
  }

  // 2. Mistrz tarcz
  const mistrzTarcz = [...wszyscy].sort((a, b) => b.tarczeLacznie - a.tarczeLacznie)[0];
  if (mistrzTarcz && mistrzTarcz.tarczeLacznie > 0) {
    ciekawostki.push({ ikona: "🛡️", tytul: "Mistrz tarcz", opis: `${mistrzTarcz.nazwa} — zdjął ${mistrzTarcz.tarczeLacznie} tarcz (śr. ${(mistrzTarcz.tarczeLacznie / mistrzTarcz.uczestnictwa).toFixed(1)} na walkę)` });
  }

  // 3. Największy awans w RANKINGU (porównanie pozycji w 1. połowie vs 2. połowie sezonu)
  if (lacznaWalka >= 4) {
    const polowa = Math.floor(lacznaWalka / 2);
    const walkiSortowane = [...walki].sort((a, b) => new Date(a.data) - new Date(b.data));
    const walkiPierwsze = walkiSortowane.slice(0, polowa);
    const walkiDrugie = walkiSortowane.slice(polowa);

    const awanseRankingowe = wszyscy.map(g => {
      const obrPierwsze = walkiPierwsze
        .map(w => w.gracze.find(gr => gr.nazwa === g.nazwa)?.obrazenia || 0)
        .filter(x => x > 0);
      const obrDrugie = walkiDrugie
        .map(w => w.gracze.find(gr => gr.nazwa === g.nazwa)?.obrazenia || 0)
        .filter(x => x > 0);
      if (obrPierwsze.length === 0 || obrDrugie.length === 0) return null;
      const srPierwsze = obrPierwsze.reduce((s, x) => s + x, 0) / obrPierwsze.length;
      const srDrugie = obrDrugie.reduce((s, x) => s + x, 0) / obrDrugie.length;
      const zmiana = srPierwsze > 0 ? ((srDrugie - srPierwsze) / srPierwsze) * 100 : 0;
      return { nazwa: g.nazwa, zmiana, srPierwsze, srDrugie };
    }).filter(Boolean);

    const najlepszaForma = [...awanseRankingowe].sort((a, b) => b.zmiana - a.zmiana)[0];
    const najgorszaForma = [...awanseRankingowe].sort((a, b) => a.zmiana - b.zmiana)[0];

    if (najlepszaForma && najlepszaForma.zmiana > 15) {
      ciekawostki.push({ ikona: "📈", tytul: "Największy awans formy", opis: `${najlepszaForma.nazwa} — wzrost o ${najlepszaForma.zmiana.toFixed(0)}% (śr. ${formatLiczby(Math.round(najlepszaForma.srPierwsze))} → ${formatLiczby(Math.round(najlepszaForma.srDrugie))} na walkę)` });
    }
    if (najgorszaForma && najgorszaForma.zmiana < -15) {
      ciekawostki.push({ ikona: "📉", tytul: "Największy spadek formy", opis: `${najgorszaForma.nazwa} — spadek o ${Math.abs(najgorszaForma.zmiana).toFixed(0)}% (śr. ${formatLiczby(Math.round(najgorszaForma.srPierwsze))} → ${formatLiczby(Math.round(najgorszaForma.srDrugie))} na walkę)` });
    }
  }

  // 3a. Awanse poziomów w sezonie
  const awansePoziomu = [];
  wszyscy.forEach(g => {
    const s=g.levelStats;
    if(s?.delta>0)awansePoziomu.push({nazwa:g.nazwa,pierwszy:s.first,ostatni:s.last,roznica:s.delta,verified:s.verified});
  });

  awansePoziomu.sort((a, b) => b.roznica - a.roznica);
  if (awansePoziomu.length > 0 && awansePoziomu.filter(a=>a.roznica===awansePoziomu[0].roznica).every(a=>a.verified)) {
    const maxAwans = awansePoziomu[0];
    ciekawostki.push({
      ikona: "⬆️",
      tytul: "Największy awans poziomów",
      opis: `${maxAwans.nazwa} — awansował z L${maxAwans.pierwszy} na L${maxAwans.ostatni} (+${maxAwans.roznica} lvl w sezonie)`
    });
    if (awansePoziomu.length > 1) {
      const lista = awansePoziomu.slice(1, 5).map(a => `${a.nazwa.replace(/™FAM™|fAM™|FAM™/g,"")} +${a.roznica}${a.verified?"":" (wstępny)"}`).join(", ");
      ciekawostki.push({
        ikona: "📈",
        tytul: "Postęp poziomów sezonu",
        opis: lista + (awansePoziomu.length > 5 ? ` i ${awansePoziomu.length - 5} innych` : "")
      });
    }
  }

  // 3b. Forma sezonu — porównanie rankingu 1. vs 2. połowy (łączne obrażenia)
  if (lacznaWalka >= 4) {
    const walkiSort2 = [...walki].sort((a, b) => new Date(a.data) - new Date(b.data));
    const pol = Math.floor(walkiSort2.length / 2);
    const obliczRank = (arr) => {
      const suma = {};
      arr.forEach(w => w.gracze.forEach(g => { suma[g.nazwa] = (suma[g.nazwa]||0) + g.obrazenia; }));
      return Object.entries(suma).sort((a,b)=>b[1]-a[1]).map(([nazwa],i)=>({nazwa,poz:i+1}));
    };
    const rank1 = obliczRank(walkiSort2.slice(0, pol));
    const rank2 = obliczRank(walkiSort2.slice(pol));
    const zmianyPol = rank2.map(r2 => {
      const r1 = rank1.find(x=>x.nazwa===r2.nazwa);
      return r1 ? { nazwa:r2.nazwa, zmiana:r1.poz-r2.poz, poz1:r1.poz, poz2:r2.poz } : null;
    }).filter(Boolean);
    const najAwansPol = [...zmianyPol].sort((a,b)=>b.zmiana-a.zmiana)[0];
    const najSpadekPol = [...zmianyPol].sort((a,b)=>a.zmiana-b.zmiana)[0];
    if (najAwansPol && najAwansPol.zmiana >= 2) {
      ciekawostki.push({ ikona: "🚀", tytul: "Najlepsza forma sezonu",
        opis: `${najAwansPol.nazwa} — z #${najAwansPol.poz1} na #${najAwansPol.poz2} w końcowym rankingu między 1. a 2. połową sezonu` });
    }
    if (najSpadekPol && najSpadekPol.zmiana <= -2) {
      ciekawostki.push({ ikona: "📉", tytul: "Najgorsza forma sezonu",
        opis: `${najSpadekPol.nazwa} — z #${najSpadekPol.poz1} na #${najSpadekPol.poz2} w końcowym rankingu między 1. a 2. połową sezonu` });
    }
    // Lista pozostałych
    const awansePol = zmianyPol.filter(z=>z.zmiana>=2).sort((a,b)=>b.zmiana-a.zmiana);
    const spadkiPol = zmianyPol.filter(z=>z.zmiana<=-2).sort((a,b)=>a.zmiana-b.zmiana);
    if (awansePol.length > 1) {
      ciekawostki.push({ ikona: "⬆️", tytul: "Gracze w formie wzrostowej",
        opis: awansePol.slice(1,5).map(a=>`${a.nazwa.replace(/™FAM™|fAM™|FAM™/g,"")} +${a.zmiana}`).join(", ") });
    }
    if (spadkiPol.length > 1) {
      ciekawostki.push({ ikona: "⬇️", tytul: "Gracze w formie spadkowej",
        opis: spadkiPol.slice(1,5).map(s=>`${s.nazwa.replace(/™FAM™|fAM™|FAM™/g,"")} ${s.zmiana}`).join(", ") });
    }
  }


  // Compare confirmed participation counts, not inferred presence.
  const najwiecejWalk=[...wszyscy].sort((a,b)=>(b.obecnosciLacznie||0)-(a.obecnosciLacznie||0))[0];
  if(najwiecejWalk?.obecnosciLacznie){
    const fr=frekwencjaDane(najwiecejWalk,lacznaWalka);
    ciekawostki.push({ikona:"🎮",tytul:"Najwięcej potwierdzonych udziałów",opis:najwiecejWalk.nazwa+" — "+fr.byl+" udziałów, "+fr.brak+" walk bez danych."});
  }

  // 5. Konsekwentny gracz — najmniejsza wariancja wyników (stabilna forma)
  if (lacznaWalka >= 3) {
    const stabilni = wszyscy.filter(g => g.uczestnictwa >= Math.ceil(lacznaWalka * 0.6)).map(g => {
      const sr = g.obrazeniaLacznie / g.uczestnictwa;
      const wariancja = g.historiaObr.reduce((s, h) => s + Math.pow(h.obr - sr, 2), 0) / g.historiaObr.length;
      const odchylenie = Math.sqrt(wariancja);
      const wskaznik = sr > 0 ? (odchylenie / sr) * 100 : 999; // niższy = bardziej stabilny
      return { nazwa: g.nazwa, wskaznik, sr };
    }).sort((a, b) => a.wskaznik - b.wskaznik);
    if (stabilni[0] && stabilni[0].wskaznik < 30) {
      ciekawostki.push({ ikona: "🎯", tytul: "Żelazna konsekwencja", opis: `${stabilni[0].nazwa} — najbardziej stabilny gracz, odchylenie tylko ${stabilni[0].wskaznik.toFixed(0)}% od swojej średniej ${formatLiczby(Math.round(stabilni[0].sr))}` });
    }
  }

  // 7. Mało zaangażowani
  const malo = wszyscy.filter(g => g.obrazeniaLacznie < 500000 && g.uczestnictwa >= Math.max(3,Math.ceil(lacznaWalka*.6)));
  if (malo.length > 0) {
    ciekawostki.push({ ikona: "💤", tytul: "Mało zaangażowani", opis: `${malo.map(g => `${g.nazwa} (${formatLiczby(g.obrazeniaLacznie)})`).slice(0, 3).join(", ")}` });
  }

  // Pasożyt eventu — stosunek obrażeń do zdobytych lvl
  const graczeZLvl = wszyscy.filter(g => {
    return g.levelStats?.verified && g.uczestnictwa >= Math.max(4,Math.ceil(lacznaWalka*.6)) && g.levelStats.delta > 0;
  });

  if (graczeZLvl.length >= 2) {
    // Oblicz obrażenia/lvl dla każdego
    const stosunki = graczeZLvl.map(g => {
      const przyrost = g.levelStats.delta;
      return { ...g, przyrostLvl: przyrost, obrNaLvl: g.obrazeniaLacznie / przyrost };
    });

    // Mediana stosunku gangu
    const sortowane = [...stosunki].sort((a,b) => a.obrNaLvl - b.obrNaLvl);
    const mediana = sortowane[Math.floor(sortowane.length/2)].obrNaLvl;

    // Pasożyt = poniżej 25% mediany
    const pasozyt = stosunki
      .filter(g => g.obrNaLvl < mediana * 0.25)
      .sort((a,b) => a.obrNaLvl - b.obrNaLvl);

    if (pasozyt.length > 0) {
      const lista = pasozyt.map(g =>
        `${g.nazwa} (${formatLiczby(Math.round(g.obrNaLvl))} obr/lvl)`
      ).join(", ");
      ciekawostki.push({
        ikona: "🪱",
        tytul: "Pasożyt eventu",
        opis: `${lista}. Niski stosunek obrażeń do przyrostu poziomu. Wskaźnik pomocniczy, nie dowód braku zaangażowania.`
      });
    }

    // Top gracz — najlepszy stosunek obr/lvl
    const najlepszy = stosunki.sort((a,b) => b.obrNaLvl - a.obrNaLvl)[0];
    if (najlepszy) {
      ciekawostki.push({
        ikona: "⚔️",
        tytul: "Walczy dla gangu",
        opis: `${najlepszy.nazwa} — ${formatLiczby(Math.round(najlepszy.obrNaLvl))} obrażeń na każdy zdobyty lvl. Gra dla gangu, nie dla rankingów.`
      });
    }
  }

  // 8. CZARNY HUMOR — ostro po bandzie
  const ostatniaWalka = [...walki].sort((a, b) => new Date(b.data) - new Date(a.data))[0];
  const lacznie = wszyscy.reduce((s, g) => s + g.obrazeniaLacznie, 0);
  const srWalka = lacznaWalka > 0 ? Math.round(lacznie / lacznaWalka) : 0;
  const srednieObr = wszyscy.length > 0 ? lacznie / wszyscy.length : 0;

  if (ostatniaWalka) {
    const ostatniRanking = [...ostatniaWalka.gracze].sort((a, b) => b.obrazenia - a.obrazenia);
    const ostatniMiejsce = ostatniRanking[ostatniRanking.length - 1];

    if (ostatniMiejsce && ostatniMiejsce.obrazenia < 10000) {
      const zlosliwe = [
        `${ostatniMiejsce.nazwa} skończył ostatni z ${formatLiczby(ostatniMiejsce.obrazenia)} obrażeniami. Twój telefon walczył dzielniej niż Ty.`,
        `${ostatniMiejsce.nazwa} — ${formatLiczby(ostatniMiejsce.obrazenia)} obrażeń. Nawet autokliker by się wstydził.`,
        `${ostatniMiejsce.nazwa} zarobił ostatnie miejsce z ${formatLiczby(ostatniMiejsce.obrazenia)} obrażeniami. Gratulacje, to wymaga talentu.`,
        `${ostatniMiejsce.nazwa} i jego ${formatLiczby(ostatniMiejsce.obrazenia)} obrażeń. Czy to celowe? Bo jeśli tak, to szczyt kunsztu.`,
      ];
      ciekawostki.push({ ikona: "🥄", tytul: "Złota łyżka — ostatnie miejsce", opis: zlosliwe[lacznaWalka % zlosliwe.length] });
    }

    const zerObr = ostatniRanking.filter(g => g.obrazenia === 0);
    if (zerObr.length > 0) {
      const zeroTeksty = [
        `${zerObr.map(g=>g.nazwa).join(", ")} zrobiło 0 obrażeń. Zero. Null. Void. Nie wiadomo czy grał czy tylko patrzył.`,
        `${zerObr.map(g=>g.nazwa).join(", ")} — 0 obrażeń w walce. Spektakularne osiągnięcie w złym kierunku.`,
        `${zerObr.map(g=>g.nazwa).join(", ")} osiągnął matematyczne minimum możliwego wkładu. Brawo.`,
      ];
      ciekawostki.push({ ikona: "👻", tytul: "Duch gangu", opis: zeroTeksty[lacznaWalka % zeroTeksty.length] });
    }
  }

  // Tarcze zamiast obrażeń
  const zerTarcz = wszyscy.filter(g => g.tarczeLacznie === 0 && g.uczestnictwa >= 3);
  if (zerTarcz.length > 0) {
    ciekawostki.push({ ikona: "🫧", tytul: "Co to są tarcze?", opis: `${zerTarcz.map(g => g.nazwa).join(", ")} przez cały sezon nie zdjął ani jednej tarczy. Może myślisz że tarcze to dekoracje? 🎨` });
  }

  // Ogromna przepaść lider vs ostatni
  if (wszyscy.length > 2) {
    const ostatni = wszyscy[wszyscy.length - 1];
    const najlepszy = wszyscy[0];
    if (ostatni.obrazeniaLacznie > 0) {
      const stosunek = Math.round(najlepszy.obrazeniaLacznie / Math.max(1, ostatni.obrazeniaLacznie));
      if (stosunek >= 5) {
        const przepasc = [
          `${najlepszy.nazwa} robi ${stosunek}× więcej niż ${ostatni.nazwa}. Grają w tę samą grę? Dowody sugerują inaczej.`,
          `${stosunek}× — taka różnica między ${najlepszy.nazwa} a ${ostatni.nazwa}. Jeden z nich gra, drugi udaje.`,
          `${ostatni.nazwa} kontra ${najlepszy.nazwa}: stosunek ${stosunek}:1. W sporcie to się nazywa walkowerem.`,
        ];
        ciekawostki.push({ ikona: "🐢", tytul: "Żółwik sezonu", opis: przepasc[lacznaWalka % przepasc.length] });
      }
    }
  }

  // Zawsze w top 3
  if (lacznaWalka >= 3) {
    const zawszeTop3 = wszyscy.filter(g =>
      g.uczestnictwa >= Math.ceil(lacznaWalka * 0.7) &&
      g.historiaObr.filter(h => {
        const wpis = g.historiaPozyc.find(p => p.walkaId === h.walkaId);
        return !!wpis && wpis.pozycja <= 3;
      }).length >= Math.ceil(g.uczestnictwa * 0.6)
    );
    if (zawszeTop3.length > 0) {
      ciekawostki.push({ ikona: "🦁", tytul: "Niezniszczalny", opis: `${zawszeTop3[0].nazwa} regularnie w TOP 3. Reszta gangu już przestała się zastanawiać dlaczego — po prostu to akceptuje.` });
    }
  }

  // Robot — stałe wyniki
  if (lacznaWalka >= 3) {
    const konsekwentny = wszyscy.filter(g => {
      if (g.uczestnictwa < 3) return false;
      const obr = g.historiaObr.map(h => h.obr);
      const srednia = obr.reduce((s,o)=>s+o,0)/obr.length;
      const odchylenie = Math.sqrt(obr.reduce((s,o)=>s+Math.pow(o-srednia,2),0)/obr.length);
      return odchylenie < srednia * 0.1 && srednia > 5000;
    });
    if (konsekwentny.length > 0) {
      ciekawostki.push({ ikona: "🤖", tytul: "Bot sezonu", opis: `${konsekwentny[0].nazwa} robi identyczne wyniki w każdej walce. Albo to talent, albo autokliker. Nie osądzamy. Naprawdę.` });
    }
  }

  // Glow up
  if (lacznaWalka >= 4) {
    const poprawil = wszyscy.filter(g => {
      if (g.historiaObr.length < 4) return false;
      const polowa = Math.floor(g.historiaObr.length / 2);
      const sr1 = g.historiaObr.slice(0, polowa).reduce((s,h)=>s+h.obr,0)/polowa;
      const sr2 = g.historiaObr.slice(polowa).reduce((s,h)=>s+h.obr,0)/(g.historiaObr.length-polowa);
      return sr2 > sr1 * 1.5;
    });
    if (poprawil.length > 0) {
      ciekawostki.push({ ikona: "📈", tytul: "Glow up sezonu", opis: `${poprawil[0].nazwa} zaczął jak praktykant, skończył jak CEO. Może w końcu odczytał powiadomienia z apki?` });
    }
  }

  // Pacyfista
  const tarczo_maniacy = wszyscy.filter(g => g.tarczeLacznie > 0 && g.obrazeniaLacznie > 0 && g.tarczeLacznie * 50000 > g.obrazeniaLacznie);
  if (tarczo_maniacy.length > 0) {
    ciekawostki.push({ ikona: "🌸", tytul: "Pacyfista gangu", opis: `${tarczo_maniacy[0].nazwa} zdejmuje tarcze zamiast zadawać obrażenia. Piękna dusza. Kompletnie bezużyteczna w walce, ale piękna.` });
  }

  // Chaos
  if (lacznaWalka >= 5) {
    const nieregularny = wszyscy.find(g => {
      if (g.uczestnictwa < 2) return false;
      const max = Math.max(...g.historiaObr.map(h=>h.obr));
      const min = Math.min(...g.historiaObr.map(h=>h.obr));
      return max > min * 10;
    });
    if (nieregularny) {
      const chaosOpisy = [
        `${nieregularny.nazwa} — raz bóg, raz złom. Nikt nie wie która wersja przyjdzie na walkę. Łącznie z nim.`,
        `${nieregularny.nazwa} ma styl "albo wszystko, albo nic". Statystycznie częściej nic.`,
        `${nieregularny.nazwa} robi wyniki od zera do bohatera. Szkoda że "bohater" zdarza się raz na 5 walk.`,
      ];
      ciekawostki.push({ ikona: "🎲", tytul: "Szaman chaosu", opis: chaosOpisy[lacznaWalka % chaosOpisy.length] });
    }
  }

  // Poniżej średniej
  const ponizejSredniej = wszyscy.filter(g => g.uczestnictwa >= Math.max(3,Math.ceil(lacznaWalka*.6)) && g.obrazeniaLacznie < srednieObr * 0.5);
  if (ponizejSredniej.length > 0) {
    const druzyna = ponizejSredniej.map(g=>g.nazwa).join(", ");
    const lajtOpisy = [
      `${druzyna} robi mniej niż połowę średniej gangu. Obecność odnotowana, wkład — mniej.`,
      `${druzyna} gra, ale gang tego prawie nie widzi. Jak drzewo w lesie które pada bez świadków.`,
      `${druzyna} poniżej 50% średniej. W szkole to byłaby dwója. Tutaj to "pełnoprawny uczestnik".`,
    ];
    ciekawostki.push({ ikona: "💤", tytul: "Drużyna Widmo", opis: lajtOpisy[lacznaWalka % lajtOpisy.length] });
  }

  // Rekord absolutny
  if (lacznaWalka >= 2) {
    const rekordzista = [...wszyscy].sort((a,b)=>Math.max(0,...b.historiaObr.map(h=>h.obr))-Math.max(0,...a.historiaObr.map(h=>h.obr)))[0];
    const maxWalka = rekordzista?.historiaObr.reduce((max,h)=>h.obr>max?h.obr:max, 0) || 0;
    if (maxWalka > 100000) {
      ciekawostki.push({ ikona: "💥", tytul: "Absolutny psychopata walki", opis: `${rekordzista.nazwa} zadał ${formatLiczby(maxWalka)} obrażeń w jednej walce. Nielegalne? Prawdopodobnie. Imponujące? Bezspornie.` });
    }
  }

  // Maruder — gra najrzadziej
  const maruder = [...wszyscy].map(g=>({g,fr:frekwencjaDane(g,lacznaWalka)})).filter(({fr})=>fr.znane>=4&&fr.nieByl>fr.byl).sort((a,b)=>b.fr.nieByl-a.fr.nieByl)[0];
  if (maruder) {
    ciekawostki.push({ ikona: "🏖️", tytul: "Urlopowicz sezonu", opis: `${maruder.g.nazwa}: ${maruder.fr.nieByl} potwierdzonych nieobecności, ${maruder.fr.byl} obecności. Brak danych i usprawiedliwienia nie są liczone jako nieobecność.` });
  }

  // Ktoś pogorszył się spektakularnie
  if (lacznaWalka >= 4) {
    const pogorszyl = wszyscy.filter(g => {
      if (g.historiaObr.length < 4) return false;
      const polowa = Math.floor(g.historiaObr.length / 2);
      const sr1 = g.historiaObr.slice(0, polowa).reduce((s,h)=>s+h.obr,0)/polowa;
      const sr2 = g.historiaObr.slice(polowa).reduce((s,h)=>s+h.obr,0)/(g.historiaObr.length-polowa);
      return sr1 > sr2 * 1.5 && sr1 > 10000;
    });
    if (pogorszyl.length > 0) {
      ciekawostki.push({ ikona: "📉", tytul: "Reverse glow up", opis: `${pogorszyl[0].nazwa} zaczął sezon jak rakieta, skończył jak mokra zapałka. Co się stało? Gang chce wiedzieć.` });
    }
  }

  // Żart o całym gangu
  const zartySezonu = [
    `Gang zadał łącznie ${formatLiczby(lacznie)} obrażeń w ${lacznaWalka} walkach. ${Math.round(lacznie/1000000)}M obrażeń. Jakby ktoś pytał. Nikt nie pyta, ale mamy liczby.`,
    `${formatLiczby(lacznie)} obrażeń łącznie. Średnio ${formatLiczby(srWalka)} na walkę. ${lacznie > 50000000 ? "Imponujące. Naprawdę." : "Mogło być gorzej. Ale mogło być dużo lepiej."}`,
    `${lacznaWalka} walk, ${formatLiczby(lacznie)} obrażeń. Statystycznie każdy w gangu ma swój wkład. Niektórzy mają go więcej. Dużo więcej.`,
    `Sezon w liczbach: ${lacznaWalka} walk, ${formatLiczby(lacznie)} obrażeń, ${wszyscy.length} graczy. Część z nich to aktywni wojownicy. Część to ambasadorzy dobrej woli. Wiadomo kto jest kim.`,
  ];
  ciekawostki.push({ ikona: "📊", tytul: "Raport końcowy", opis: zartySezonu[lacznaWalka % zartySezonu.length] });

  return { wszyscy, ciekawostki, lacznaWalka };
}

function formatLiczby(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(2).replace(".", ",") + "M";
  if (n >= 1000) return (n / 1000).toFixed(2).replace(".", ",") + "k";
  return n==null?"?":n.toString();
}

function GraczRaport({ g, i, linie, kolor, total, odznaki }) {
  const [rozwiniety, setRozwiniety] = useState(false);
  const mojeOdznaki = odznaki?.[g.nazwa] || [];
  return (
    <div style={{ marginBottom: 8, borderRadius: 8, overflow: "hidden", border: `1px solid ${kolor}33`, background: "rgba(0,0,0,0.2)" }}>
      <button type="button" className="war-report-toggle" aria-expanded={rozwiniety} onClick={() => setRozwiniety(p=>!p)} style={{
        display: "flex", alignItems: "center", gap: 10,
        padding: "10px 12px", cursor: "pointer",
        background: rozwiniety ? `${kolor}11` : "transparent",
      }}>
        <div style={{ fontSize: 16, width: 24, textAlign: "center", flexShrink: 0 }}>
          {i===0?"👑":i===1?"🥈":i===2?"🥉":"👤"}
        </div>
        <div style={{ flex: 1 }}>
          <span style={{ fontSize: 13, fontWeight: "bold", color: kolor }}>{g.nazwa}</span>
          {mojeOdznaki.length > 0 && (
            <span style={{ marginLeft: 6 }}>
              {mojeOdznaki.map((o,idx) => (
                <span key={idx} title={o.tytul}><WarBadge title={o.tytul} fallback={o.ikona} small/></span>
              ))}
            </span>
          )}
          <span style={{ fontSize: 10, color: "var(--family-muted,#555)", marginLeft: 8 }}>
            #{g.pozycjaSezonu} · {formatLiczby(g.obrazeniaLacznie)} obrażeń · {g.uczestnictwa} wpisów
          </span>
        </div>
        <div style={{ fontSize: 11, color: "var(--family-muted,#aaa)" }}>{rozwiniety ? "▲" : "▼"}</div>
      </button>
      {rozwiniety && (
        <div style={{ padding: "0 12px 12px", borderTop: `1px solid ${kolor}22` }}>
          {linie.map((l, li) => (
            <div key={li} style={{
              fontSize: 11, color: "#bbb", lineHeight: 1.7,
              padding: "6px 0",
              borderBottom: li < linie.length-1 ? "1px solid #1a1a2e" : "none",
            }}>{l}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function generujOsobistePodsuamowanie(g, wszyscy, lacznaWalka) {
  const pozycja = g.pozycjaSezonu;
  const total = wszyscy.length;
  const srednia = Math.round(g.obrazeniaLacznie / Math.max(g.uczestnictwa, 1));
  const sredniaGangu = Math.round(wszyscy.reduce((s,x)=>s+x.obrazeniaLacznie,0) / Math.max(wszyscy.reduce((s,x)=>s+x.uczestnictwa,0),1));


  const maxWalka = g.historiaObr.length > 0 ? Math.max(...g.historiaObr.map(h=>h.obr)) : 0;
  const minWalka = g.historiaObr.length > 0 ? Math.min(...g.historiaObr.map(h=>h.obr)) : 0;
  const rozpitosc = maxWalka > 0 ? Math.round(maxWalka / Math.max(minWalka, 1)) : 1;

  const zmianaPoz = pozycjeWspolnychWalk(g);

  // Trend — porównaj pierwszą i drugą połowę walk
  let trend = "stały";
  if (g.historiaObr.length >= 4) {
    const pol = Math.floor(g.historiaObr.length / 2);
    const sr1 = g.historiaObr.slice(0, pol).reduce((s,h)=>s+h.obr,0)/pol;
    const sr2 = g.historiaObr.slice(pol).reduce((s,h)=>s+h.obr,0)/(g.historiaObr.length-pol);
    if (sr2 > sr1 * 1.3) trend = "rosnący";
    else if (sr2 < sr1 * 0.7) trend = "spadający";
  }

  const linie = [];

  // Pozycja w rankingu
  if (pozycja === 1) {
    linie.push("Najlepszy w gangu w tym sezonie. Albo faktycznie dobry, albo reszta się nie starała. Prawdopodobnie jedno i drugie.");
  } else if (pozycja <= 3) {
    linie.push(`TOP ${pozycja} gangu. Blisko szczytu. Dalej jest tylko ${wszyscy[0].nazwa} — ale o tym raczej wiadomo.`);
  } else if (pozycja > total - 2) {
    linie.push(`Pozycja ${pozycja} z ${total}. Podium jest w tej samej galaktyce, ale na innej planecie.`);
  } else {
    linie.push(`Pozycja ${pozycja} z ${total}. Środek stawki — bezpieczna strefa dla tych co nie chcą się wyróżniać ani za bardzo, ani za mało.`);
  }

  const fr=frekwencjaDane(g,lacznaWalka);
  linie.push("Obecność: "+fr.byl+" potwierdzonych, "+fr.nieByl+" nieobecności, "+fr.usp+" usprawiedliwionych, "+fr.brak+" bez danych."+(fr.procent===null?" Brak podstaw do procentowej oceny.":" Frekwencja w rozstrzygniętych walkach: "+fr.procent+"%."));


  // Obrażenia vs średnia gangu
  const stosunekDoSredniej = srednia / Math.max(sredniaGangu, 1);
  if (stosunekDoSredniej > 1.5) {
    linie.push(`Średnio ${formatLiczby(srednia)} obrażeń na walkę — ${Math.round((stosunekDoSredniej-1)*100)}% powyżej średniej gangu. Liczby nie kłamią, choć czasem chciałyby.`);
  } else if (stosunekDoSredniej > 1.1) {
    linie.push(`Średnio ${formatLiczby(srednia)} obrażeń na walkę — lekko powyżej przeciętnej. Gang docenia. Ale po cichu.`);
  } else if (stosunekDoSredniej > 0.7) {
    linie.push(`Średnio ${formatLiczby(srednia)} obrażeń na walkę — w okolicach średniej gangu. Solidna mediokerność, jak to się mówi.`);
  } else {
    linie.push(`Średnio ${formatLiczby(srednia)} obrażeń na walkę — ${Math.round((1-stosunekDoSredniej)*100)}% poniżej średniej. Statystyki wolą nie komentować. My też.`);
  }

  // Tarcze
  if (g.tarczeLacznie > 0) {
    const tarczNaWalke = (g.tarczeLacznie / g.uczestnictwa).toFixed(1);
    if (parseFloat(tarczNaWalke) >= 2) {
      linie.push(`${g.tarczeLacznie} tarcz w sezonie (${tarczNaWalke} na walkę). Entuzjasta defensywy. Albo po prostu lubi klikać w tarcze.`);
    } else if (g.tarczeLacznie > 0) {
      linie.push(`${g.tarczeLacznie} tarcz w sezonie. Zdarzało się. Głównie przez przypadek, ale liczy się wynik.`);
    }
  } else if (g.uczestnictwa >= 3) {
    linie.push(`Zero tarcz w całym sezonie. Konsekwentne podejście. Można to nazwać stylem.`);
  }

  // Trend
  if (trend === "rosnący") {
    linie.push(`Forma wzrostowa w drugiej połowie sezonu. Późny rozkwit? Może. Albo w końcu przeczytał jak grać.`);
  } else if (trend === "spadający") {
    linie.push(`Forma spadkowa w drugiej połowie. Wypalenie, nuda, inne priorytety? Dane milczą. My nie.`);
  }

  // Rozpiętość wyników
  if (rozpitosc >= 10 && g.uczestnictwa >= 3) {
    linie.push(`Rozpiętość wyników ${formatLiczby(minWalka)}–${formatLiczby(maxWalka)}. Można grać jak bóg albo jak obserwator. I jedno i drugie ma miejsce w tej historii.`);
  } else if (rozpitosc <= 2 && g.uczestnictwa >= 3 && srednia > 10000) {
    linie.push(`Wyniki równe jak stół. ${formatLiczby(minWalka)}–${formatLiczby(maxWalka)}. Regularność godna szacunku. Albo autokliker. Nie osądzamy.`);
  }

  // Progres poziomów walka po walce
  const histLvl = g.historiaPoziomow || [];
  if(g.levelStats?.reason&&histLvl.length!==1){
    linie.push("Progres LVL: "+g.levelStats.reason+".");
  } else if (histLvl.length >= 2) {
    const roznicaLvl = g.levelStats.delta;
    const sekwencja = histLvl.map((h, i) => {
      if (i === 0) return `L${h.poziom}`;
      const delta = h.poziom - histLvl[i-1].poziom;
      return `L${h.poziom}${delta > 0 ? `(+${delta})` : ""}`;
    }).join(" → ");
    if (!g.levelStats.verified) {
      linie.push(`Zapisany progres LVL: ${sekwencja}. Łącznie +${roznicaLvl} lvl (wynik wstępny, odczyty bez flagi).`);
    } else if (roznicaLvl > 0) {
      linie.push(`Progres lvl: ${sekwencja}. Łącznie +${roznicaLvl} lvl. ${
        roznicaLvl >= 50 ? "Intensywne granie. Widać zaangażowanie." :
        roznicaLvl >= 20 ? "Solidny progres. Gang to zauważa." :
        "Rośnie powoli. Ale rośnie."}`);
    } else {
      linie.push(`Progres lvl: ${sekwencja}. Bez zmian. Stabilizacja? Albo stagnacja. Cienka linia.`);
    }
  } else if (histLvl.length === 1) {
    linie.push(`Aktualny poziom: L${histLvl[0].poziom}${g.levelStats?.legacy?" (bez flagi pewności)":""}. Wgrywaj screeny aktywności regularnie żeby śledzić progres walka po walce.`);
  }

  // Zmiana pozycji
  if (zmianaPoz !== null && Math.abs(zmianaPoz) >= 1 && g.uczestnictwa >= 2) {
    if (zmianaPoz > 0) {
      linie.push(`Awans o ${zmianaPoz} ${zmianaPoz===1?"miejsce":zmianaPoz<5?"miejsca":"miejsc"} w rankingu między pierwszym a ostatnim zapisanym występem. Forma wzrostowa. Odnotowane.`);
    } else if (zmianaPoz < 0) {
      linie.push(`Spadek o ${Math.abs(zmianaPoz)} ${Math.abs(zmianaPoz)===1?"miejsce":Math.abs(zmianaPoz)<5?"miejsca":"miejsc"} w rankingu między pierwszym a ostatnim zapisanym występem. Forma się nie poprawia. Dane też tego nie ukrywają.`);
    }
  }

  // Stosunek obrażeń do zdobytych lvl
  const histLvlOsobisty = g.historiaPoziomow || [];
  if (g.levelStats?.verified && histLvlOsobisty.length >= 2) {
    const lvlStart2 = g.levelStats.first;
    const lvlEnd2 = g.levelStats.last;
    const przyrostLvl = g.levelStats.delta;
    if (przyrostLvl > 0) {
      const obrNaLvl = Math.round(g.obrazeniaLacznie / przyrostLvl);
      // Oblicz medianę gangu dla porównania
      const stosunkiGangu = wszyscy
        .filter(x => x.levelStats?.verified && x.levelStats.delta>0)
        .map(x => x.obrazeniaLacznie/x.levelStats.delta)
        .sort((a,b)=>a-b);
      const medGangu = stosunkiGangu.length > 0 ? stosunkiGangu[Math.floor(stosunkiGangu.length/2)] : 0;
      const procMediany = medGangu > 0 ? Math.round(obrNaLvl/medGangu*100) : null;

      if (procMediany !== null && procMediany < 25) {
        linie.push(`${formatLiczby(obrNaLvl)} obr/lvl (+${przyrostLvl} lvl, L${lvlStart2}→L${lvlEnd2}). Tylko ${procMediany}% mediany gangu — zdobywa lvl gdzie indziej, nie w walkach. Wskaźnik do sprawdzenia, nie dowód gry poza gangiem.`);
      } else if (procMediany !== null && procMediany >= 150) {
        linie.push(`${formatLiczby(obrNaLvl)} obr/lvl (+${przyrostLvl} lvl, L${lvlStart2}→L${lvlEnd2}). ${procMediany}% mediany gangu — walczy i walczy dobrze.`);
      } else {
        linie.push(`${formatLiczby(obrNaLvl)} obr/lvl (+${przyrostLvl} lvl, L${lvlStart2}→L${lvlEnd2}).`);
      }
    }
  }

  // Rekord
  if (maxWalka > 0 && g.uczestnictwa >= 2) {
    linie.push(`Rekord sezonu: ${formatLiczby(maxWalka)} obrażeń w jednej walce. Zapamiętany. Przynajmniej przez apkę.`);
  }

  return linie;
}

// Liczy zaangażowanie w karty (posiadane/duplikaty/zamknięte talie) dla każdego członka
function obliczDaneKartowe(czlonkowie, talie, posiadane, duplikaty) {
  if (!czlonkowie?.length || !talie?.length) return {};
  const wynik = {};
  czlonkowie.forEach(o => {
    let posiada = 0, mozliwe = 0, dup = 0, talieZamkniete = 0;
    talie.forEach(t => {
      const karty = t.karty || [];
      if (karty.length === 0) return;
      mozliwe += karty.length;
      let maWszystkie = true;
      karty.forEach(k => {
        const klucz = `${o.id}_${t.id}_${k.nazwa}`;
        if (posiadane[klucz]) posiada++;
        else maWszystkie = false;
        if (duplikaty[klucz]) dup += duplikaty[klucz];
      });
      if (maWszystkie) talieZamkniete++;
    });
    wynik[o.nazwa || o.id] = {
      posiada, mozliwe,
      krag: o.krag || 1,
      procent: mozliwe > 0 ? Math.round(posiada / mozliwe * 100) : 0,
      duplikaty: dup,
      talieZamkniete,
      talieLacznie: talie.filter(t => (t.karty || []).length > 0).length,
    };
  });
  return wynik;
}

function PodsumowanieSezonu({ podsumowanie, zapiszWalki, walki, readonly=false, isAdmin=false, czlonkowie=[], talie=[], posiadane={}, duplikaty={}, previousSeason, seasonCaption, onOpenProfile, identityVisual }) {
  const [criterion,setCriterion]=useState("damage");
  const [edycjaGracza, setEdycjaGracza] = useState(null);
  const [nowyNick, setNowyNick] = useState("");
  const [analizaAI, setAnalizaAI] = useState("");
  const [analizaLadowanie, setAnalizaLadowanie] = useState(false);

  const { wszyscy, ciekawostki, lacznaWalka } = podsumowanie || {wszyscy:[],ciekawostki:[],lacznaWalka:0};
  const seasonArt=useMemo(()=>{
    if(readonly||!identityVisual)return new Map();
    const art=identityVisual.seasonMany(wszyscy,walki);
    return new Map(wszyscy.map((g,i)=>[g.nazwa,art[i]]));
  },[readonly,identityVisual,wszyscy,walki]);
  const odznakiSezonu = Object.assign(Object.create(null),obliczOdznaki(wszyscy, walki, lacznaWalka));
  const mozeEdytowac = isAdmin && !readonly && typeof zapiszWalki === "function";
  const war = statystykiWarRoom(walki, wszyscy);
  for(const {nazwa,...award} of premiumWarAwards(wszyscy,war)){(odznakiSezonu[nazwa] ||= []).push(award);}
  const ranking = smartWarRanking(wszyscy,criterion,war.priorytet);

  // Scal wszystkie wystąpienia starego nicku na nowy we wszystkich walkach
  const scalajNick = (staryNick, nowyNickVal) => withProtectedOperation(async () => {
    if(!mozeEdytowac)return;
    if (!nowyNickVal.trim() || staryNick === nowyNickVal.trim()) {
      setEdycjaGracza(null);
      return;
    }
    const zaktualizowane = walki.map(w => ({...w,gracze:scalGraczy(w.gracze.map(g=>g.nazwa===staryNick?{...g,nazwa:nowyNickVal.trim()}:g))}));
    if(zaktualizowane.some(w=>w.gracze.some(g=>g.konfliktOdczytu))){alert("Rozbieżne wyniki w historii. Nie scalono.");return;}
    if(!window.confirm("Scalić wskazane nicki we wszystkich walkach?"))return;
    if(!await zapiszAutoBackup("przed_naprawa_walk")){alert("Nie wykonano kopii bezpieczeństwa.");return;}
    try{await zapiszWalki(zaktualizowane);}catch(e){return;}
    setEdycjaGracza(null);
    alert(`✓ Zmieniono "${staryNick}" → "${nowyNickVal.trim()}" we wszystkich walkach`);
  });

  const generujAnalizeAI = async () => {
    if (!isAdmin || readonly || analizaLadowanie) return;
    setAnalizaLadowanie(true);
    try {
      const daneKartowe = obliczDaneKartowe(czlonkowie, talie, posiadane, duplikaty);
      const waznaWalki = uporzadkujWalki(walki).filter(w => w.wazna);
      const totalObr = wszyscy.reduce((s, g) => s + g.obrazeniaLacznie, 0);
      const priorytet = new Map(war.priorytet.map(g=>[g.nazwa,g]));
      const obrWazne = (nazwa) => priorytet.get(nazwa)?.obrazenia||0;
      const totalObrWazne = wszyscy.reduce((s, g) => s + obrWazne(g.nazwa), 0);

      const tabela = wszyscy.map(g => {
        const obecnoscWazne = waznaWalki.length > 0
          ? waznaWalki.filter(w => w.gracze.some(gr => gr.nazwa === g.nazwa && (gr.bylNaWalce === true))).length
          : null;
        const nieobecnoscWazne = waznaWalki.length > 0
          ? waznaWalki.filter(w => w.gracze.some(gr => gr.nazwa === g.nazwa && gr.bylNaWalce === false)).length
          : null;
        const procWklad = totalObr > 0 ? ((g.obrazeniaLacznie / totalObr) * 100).toFixed(1) : "0";
        const karty = daneKartowe[g.nazwa];
        const kartyTxt = karty
          ? `karty: zamknięte kręgi ${Math.max(0, karty.krag - 1)}, w obecnym kręgu (K${karty.krag}) ${karty.posiada}/${karty.mozliwe} (${karty.procent}%), duplikaty: ${karty.duplikaty}, talie zamknięte w tym kręgu: ${karty.talieZamkniete}/${karty.talieLacznie}`
          : "brak danych o kartach";
        const ow = obrWazne(g.nazwa);
        const wazneObrTxt = waznaWalki.length > 0
          ? `, obrażenia w ważnych walkach: ${ow} (${totalObrWazne > 0 ? ((ow / totalObrWazne) * 100).toFixed(1) : "0"}% wkładu drużyny w ważnych${priorytet.get(g.nazwa)?.wpisy ? `, śr. ${Math.round(ow / priorytet.get(g.nazwa).wpisy)} na wpis` : ""})`
          : "";
        return `- ${g.nazwa}: wpisy w rankingu ${g.uczestnictwa}/${lacznaWalka}, śr. obrażenia ${Math.round(g.obrazeniaLacznie / g.uczestnictwa)}, łączne obrażenia ${g.obrazeniaLacznie} (${procWklad}% wkładu drużyny)${waznaWalki.length > 0 ? `, ważne walki: był na ${obecnoscWazne}/${waznaWalki.length}, nieobecny na ${nieobecnoscWazne}/${waznaWalki.length}, usprawiedliwiony ${priorytet.get(g.nazwa)?.usp||0}, brak danych ${priorytet.get(g.nazwa)?.brak||0}` : ""}${wazneObrTxt}, potwierdzone udziały ${g.obecnosciLacznie||0}, nieobecności ${g.nieobecnosciLacznie||0}, usprawiedliwienia ${g.usprawiedliwieniaLacznie||0}, brak danych ${frekwencjaDane(g,lacznaWalka).brak}, ${kartyTxt}`;
      }).join("\n");

      const prompt = `Jesteś analitykiem gangu ™FAM™ w grze mobilnej The Gang. Masz pełne statystyki sezonu dla wszystkich członków gangu. Zrób dogłębną, rzeczową analizę po polsku.

Sezon: ${lacznaWalka} walk łącznie, w tym ${waznaWalki.length} oznaczonych jako WAŻNE (liczą się dużo bardziej niż zwykłe — to na nich mierzymy zaangażowanie).

Dane graczy:
${tabela}

WAŻNE zasady oceny:
- Nie znamy dat dołączenia wszystkich członków; nie oceniaj za brak wpisów przed pierwszym odnotowanym występem. Niski wynik nie dowodzi motywacji. Brak danych o obecności nie jest nieobecnością. Usprawiedliwienia nie są nieobecnościami nieusprawiedliwionymi. Nie wyciągaj negatywnych wniosków z nieznanych statusów ani z samego wpisu w rankingu.
- Karty: po zamknięciu kręgu gracz zaczyna zbierać od nowa, więc niski postęp w obecnym kręgu u kogoś, kto ma zamknięte kręgi, NIE jest słabością. Oceniaj zaangażowanie w karty łącznie: zamknięte kręgi + postęp w obecnym.
- Obrażenia zadane w ważnych walkach liczą się najbardziej (obok obecności). Ktoś obecny na ważnej walce, ale z bardzo niskimi obrażeniami tam, jest słaby mimo obecności.

Przeanalizuj i napisz zwięzły raport zawierający:
1. **Kto najbardziej odstaje** — najsłabsze statystyki, szczególnie nieobecności na WAŻNYCH walkach (to priorytet numer jeden) i niski wkład w łączne obrażenia drużyny.
2. **Kandydaci do wymiany** — konkretne nicki osób, które najbardziej odbiegają od reszty gangu i powinny zostać rozważone do wymiany/zastąpienia. Uzasadnij każdego krótko.
3. **Gra dla drużyny czy pod siebie** — wskaż kto realnie wnosi wkład w wyniki drużyny (wysoki % łącznych obrażeń, obecność na ważnych walkach) a kto jest pasywny lub tylko "numerem" w gangu (siedzi, nie bije, nie bierze udziału w ważnych momentach).
4. **Ogólna ocena drużyny** — krótkie podsumowanie kondycji gangu jako całości.

Pisz konkretnie, z nickami, bez lania wody. Styl rzeczowy ale może być z lekkim humorem charakterystycznym dla gangu (jak w innych tekstach apki). Maksymalnie 300-350 słów.`;

      const res = await fetch("/api/gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Błąd serwera");
      const txt = (data.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
      if (txt) setAnalizaAI(txt);
      else alert("⚠️ Nie udało się wygenerować analizy. Spróbuj ponownie.");
    } catch (e) {
      alert("⚠️ Błąd generowania analizy: " + e.message);
    }
    setAnalizaLadowanie(false);
  };

  return (
    <div className="family-war-room">
      <style data-family-war-room-styles>{WAR_ROOM_STYLES}</style>
      <header className="war-hero" style={{"--war-art":`url("${GANG_ART_PATH}bg-important.webp")`}}>
        <BattleArtwork file="family.webp" fallback="🛡️"/>
        <div className="war-eyebrow">{readonly?"ARCHIWUM OPERACYJNE":"RAPORT OPERACYJNY SEZONU"}</div>
        <h2>FAMILY WAR ROOM</h2>
        <p>{readonly?"Sezon archiwalny":"Aktualny sezon"} · {lacznaWalka} walk</p>
      </header>
      <div className="war-kpis">
        <div className="war-kpi"><strong>{war.walki}</strong><span>Rozegrane walki</span></div>
        <div className="war-kpi"><strong><em className="war-positive">{war.wygrane}</em> / <em className="war-negative">{war.przegrane}</em></strong><span>Wygrane / przegrane</span></div>
        <div className="war-kpi"><strong>{war.skutecznosc===null?"—":war.skutecznosc.toLocaleString("pl-PL")+"%"}</strong><span>Skuteczność ({war.rozstrzygniete} rozstrz.)</span></div>
        <div className="war-kpi"><strong>{formatWarDamage(war.obrazenia)}</strong><span>Łączne obrażenia</span></div>
      </div>
      {war.rozstrzygniete>0&&<div className="war-balance" role="img" aria-label={"Bilans: "+war.wygrane+" wygranych, "+war.przegrane+" przegranych"}><i style={{flex:war.wygrane}}/><i style={{flex:war.przegrane}}/></div>}

      {war.nieznane>0&&<p className="war-note">Nieznany wynik: {war.nieznane} walk. Nie wliczamy ich do skuteczności.</p>}
      {!lacznaWalka&&<><WarComparison walki={walki} previous={previousSeason} readonly={readonly}/>{isAdmin&&!readonly&&<WarCommand report={warCommandCenter(wszyscy,czlonkowie,walki)}/>}</>}
      {!lacznaWalka&&<div className="war-section war-empty"><h3>Nowy rozdział FAMILY</h3><p className="war-note">Brak zapisanych walk. Statystyki i podium pojawią się po dodaniu pierwszej walki.</p></div>}
      {lacznaWalka>0&&<>
      <WarSummaryTables players={wszyscy} war={war} roster={czlonkowie} onOpenProfile={readonly?undefined:onOpenProfile} identityEmblem={g=>seasonArt.get(g.nazwa)?.emblem}/>
      {wszyscy.length>0&&<section className="war-section">
        <h3>ELITA FAMILY · TOP 3</h3>
        <div className={"war-podium war-podium-"+Math.min(3,wszyscy.length)}>
          {wszyscy.slice(0,3).map((g,i)=><div key={g.nazwa} data-rank={i+1} className="war-podium-card"><WarIdentityEmblem kind="podium" asset={seasonArt.get(g.nazwa)?.emblem} fallback={<BattleArtwork file={"medal-"+(i+1)+".webp"} fallback={["🥇","🥈","🥉"][i]} kind="medal"/>}/><strong>#{i+1}</strong><b>{g.nazwa}</b><span>{formatLiczby(g.obrazeniaLacznie)}</span></div>)}
        </div>
      </section>}
      <WarComparison walki={walki} previous={previousSeason} readonly={readonly}/>
      {isAdmin&&!readonly&&<WarCommand report={warCommandCenter(wszyscy,czlonkowie,walki)}/>}
      <details className="war-section" open><summary>📈 Forma gangu <small>Ostatnie zapisane walki</small></summary>
        <div className="war-content"><p className="war-note">Obrażenia drużyny w ostatnich pięciu walkach (chronologicznie).</p>
          {war.ostatnie.map(w=><div className="war-trend-row" key={w.id}><span>{w.nazwa||w.id}</span><b>{formatLiczby(w.obrazenia)}</b><div className="war-bar"><i style={{width:100*w.obrazenia/Math.max(1,...war.ostatnie.map(x=>x.obrazenia))+"%"}}/></div><small>{w.wynik===true?"WYGRANA":w.wynik===false?"PRZEGRANA":"NIEZNANY WYNIK"}</small></div>)}
        </div>
      </details>
      <details className="war-section"><summary>⭐ Walki priorytetowe <small>{war.wazne.length} ważnych walk</small></summary><div className="war-content">
        {!war.wazne.length?<p className="war-note">Nie oznaczono jeszcze ważnych walk.</p>:<><p className="war-note">Potwierdzona obecność jest oddzielona od wpisów w rankingu. Brak danych nie jest nieobecnością.</p><div className="war-priority-list">{war.priorytet.map(g=><div key={g.nazwa} className="war-priority-row"><b>{g.nazwa}</b><strong>{formatLiczby(g.obrazenia)}</strong><small>Śr. {g.wpisy?formatLiczby(Math.round(g.obrazenia/g.wpisy)):"—"} · {g.wpisy} wpisów</small><small>Był {g.byl} · Nie był {g.nieByl} · Usp. {g.usp} · Brak {g.brak}</small></div>)}</div></>}
      </div></details>
      {mozeEdytowac&&<p className="war-note">Administrator: użyj przycisku edycji w rankingu, aby scalić błędny nick.</p>}

      {/* Ciekawostki */}
      <details className="war-section"><summary>🎭 Wyróżnienia sezonu</summary><div className="war-content">
        {ciekawostki.map((c, i) => {
          // Kolory zależne od charakteru nagrody
          const ikonyZlote = ["👑","💥","🦁","🤖","📈","🎯","🛡️","🎮"];
          const ikonyRed = ["🥄","👻","🐢","💤","📉","🏖️","🌸","🎲","🫧"];
          const isGold = ikonyZlote.includes(c.ikona);
          const isRed = ikonyRed.includes(c.ikona);
          const borderColor = isGold ? "#ffd70033" : isRed ? "#f5544422" : "#2a2a3a";
          const bgColor = isGold ? "rgba(255,215,0,0.05)" : isRed ? "rgba(255,50,50,0.04)" : "rgba(255,255,255,0.03)";
          const titleColor = isGold ? "#ffd700" : isRed ? "#f88" : "#aaa";
          return (
            <div key={i} style={{
              background: bgColor, border: `1px solid ${borderColor}`,
              borderRadius: 8, padding: "10px 12px", marginBottom: 6,
              display: "flex", gap: 10, alignItems: "flex-start",
              animation: `slideInLeft 0.3s ${i * 0.04}s both`,
            }}>
              <div style={{ fontSize: 22, flexShrink: 0, width: 28, textAlign: "center" }}>{c.ikona}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: "bold", color: titleColor, marginBottom: 3 }}>{c.tytul}</div>
                <div style={{ fontSize: 11, color: "#bbb", lineHeight: 1.5 }}>{c.opis}</div>
              </div>
            </div>
          );
        })}
      </div></details>

      <WarBadgeGallery awards={odznakiSezonu}/>
      {/* Odznaki sezonu */}
      {Object.keys(odznakiSezonu).length > 0 && (
        <details className="war-section"><summary>🏅 Odznaki sezonu</summary><div className="war-content">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {wszyscy.map(g => {
              const odzn = odznakiSezonu[g.nazwa] || [];
              if (odzn.length === 0) return null;
              return (
                <div key={g.nazwa} style={{ padding: "8px 12px", borderRadius: 8, background: "rgba(0,0,0,0.2)", border: "1px solid var(--family-line,#2a2a3a)" }}>
                  <div style={{ fontSize: 11, color: "var(--family-tone,#ffd700)", fontWeight: "bold", marginBottom: 6 }}>
                    {g.nazwa.replace(/™FAM™|fAM™|FAM™/g,"")}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    {odzn.map((o, i) => (
                      <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                        <WarBadge title={o.tytul} fallback={o.ikona}/>
                        <div>
                          <div style={{ fontSize: 11, color: "var(--family-ink,#ddd)", fontWeight: "bold" }}>{o.tytul}</div>
                          <div style={{ fontSize: 10, color: "var(--family-muted,#777)", lineHeight: 1.4 }}>{o.opis}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            }).filter(Boolean)}
          </div>
        </div></details>
      )}

      {/* Osobiste podsumowania */}
      <details className="war-section"><summary>📋 Akta członków</summary><div className="war-content">
        <div style={{ fontSize: 10, color: "var(--family-muted,#555)", marginBottom: 10 }}>Indywidualna ocena każdego gracza na podstawie statystyk sezonu.</div>
        {wszyscy.map((g, i) => {
          const linie = generujOsobistePodsuamowanie(g, wszyscy, lacznaWalka);
          const kolor = i===0?"#ffd700":i===1?"#c0c0c0":i===2?"#cd7f32":i>=wszyscy.length-2?"#f55":"#888";
          return <GraczRaport key={g.nazwa} g={g} i={i} linie={linie} kolor={kolor} odznaki={odznakiSezonu} />;
        })}
      </div></details>

      <WarSocialReport players={wszyscy} war={war} caption={seasonCaption||"Aktualny sezon"}/>

      {/* Pełny ranking z edycją */}
      <details className="war-section"><summary>⚔️ Ranking sezonu</summary><div className="war-content">
        <label className="war-rank-label">Kryterium rankingu<select aria-label="Kryterium rankingu" value={criterion} onChange={e=>{setCriterion(e.target.value);setEdycjaGracza(null);}}>{WAR_RANK_CRITERIA.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <p className="war-note">Remisy mają wspólne miejsce; brak danych nie jest zerem. * Przyrost wstępny (odczyty bez flagi). Frekwencja wyłącznie w rozstrzygniętych statusach.</p>
        {ranking.map(({g,value,rank}, i) => {
          const kolor = i === 0 ? "#ffd700" : i === 1 ? "#c0c0c0" : i === 2 ? "#cd7f32" : "#888";
          const sredniaObr = g.damageSamples?Math.round(g.obrazeniaLacznie / g.damageSamples):null;
          const sredniaTarcz = (g.tarczeLacznie / g.uczestnictwa).toFixed(1);
          const forma=formaPieciu(g.historiaObr);
          const edytuje = mozeEdytowac && edycjaGracza === g.nazwa;
          const lvlEnd = g.levelStats?.last??null;
          const levelDelta = g.levelStats?.delta??null;

          return (
            <div key={g.nazwa} className="war-ranked-player" data-player={g.nazwa} style={{
              background: edytuje ? "var(--family-surface,rgba(255,215,0,0.08))" : i < 3 ? `linear-gradient(90deg, ${kolor}15, transparent)` : "rgba(255,255,255,0.02)",
              border: edytuje ? `1px solid ${kolor}88` : "1px solid var(--family-line,#2a2a3a)",
              borderLeft: `3px solid ${kolor}`,
              borderRadius: 6, padding: 10, marginBottom: 4,
            }}>
              {edytuje ? (
                // Tryb edycji nicku
                <div>
                  <div style={{ fontSize: 11, color: "var(--family-tone,#ffd700)", marginBottom: 6 }}>
                    ✏️ Zmień nick gracza #{i + 1} (zmiana dotyczy WSZYSTKICH walk w historii)
                  </div>
                  <input
                    value={nowyNick}
                    onChange={e => setNowyNick(e.target.value)}
                    placeholder={g.nazwa}
                    autoFocus
                    style={{ width: "100%", padding: "6px 8px", background: "var(--family-surface,#12122a)", border: "1px solid var(--family-line,#444)", borderRadius: 4, color: "#fff", fontSize: 12, marginBottom: 8, boxSizing: "border-box" }}
                  />
                  <div style={{ fontSize: 10, color: "var(--family-muted,#888)", marginBottom: 8 }}>
                    💡 Jeśli AI zapisała tę samą osobę jako dwa różne nicki, wpisz poprawny nick — statystyki się scalą.
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => scalajNick(g.nazwa, nowyNick)} style={{ flex: 1, padding: "6px", background: "rgba(0,200,100,0.15)", border: "1px solid #0c6", borderRadius: 5, color: "#0c6", cursor: "pointer", fontSize: 12, fontWeight: "bold" }}>✓ Zapisz</button>
                    <button onClick={() => setEdycjaGracza(null)} style={{ padding: "6px 12px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--family-line,#444)", borderRadius: 5, color: "var(--family-muted,#888)", cursor: "pointer", fontSize: 12 }}>Anuluj</button>
                  </div>
                </div>
              ) : (
                // Tryb widoku
                <>
                  <div className={"war-rank-head"+(mozeEdytowac?" war-rank-head-admin":"")}>
                    <span className="war-rank-place" style={{color:kolor}}>{rank===null?"—":rank+"."}</span>
                    <span className="war-rank-name"><WarIdentityEmblem asset={seasonArt.get(g.nazwa)?.emblem}/>{onOpenProfile&&!readonly&&profileMember(czlonkowie,g.nazwa)?<button type="button" className="pp-name" onClick={()=>onOpenProfile(g.nazwa)} aria-label={"Profil "+g.nazwa}>{g.nazwa}</button>:g.nazwa}</span>
                    <span className="war-rank-entries">{g.uczestnictwa}/{lacznaWalka} wpisów</span>
                    {mozeEdytowac && <button aria-label={"Zmień nick "+g.nazwa} onClick={() => { setEdycjaGracza(g.nazwa); setNowyNick(g.nazwa); }} className="war-edit">✏️</button>}
                  </div>
                  <div className="war-rank-value"><span>{WAR_RANK_CRITERIA.find(([id])=>id===criterion)?.[1]}</span><strong>{value===null?"—":criterion==="attendance"?value.toLocaleString("pl-PL",{maximumFractionDigits:1})+"%":criterion==="level"?(value>0?"+":"")+value+(levelProvisional(g.levelStats)?"*":""):criterion==="shields"?value:formatWarDamage(value)}</strong>{criterion==="attendance"&&<small>{(g.obecnosciLacznie||0)+(g.nieobecnosciLacznie||0)} znanych statusów</small>}</div>
                  <div className="war-rank-grid">
                    <div className="war-rank-stat"><span>Łącznie</span><strong>{formatWarDamage(g.damageTotal)}</strong></div>
                    <div className="war-rank-stat"><span>Średnio na wpis</span><strong>{formatWarDamage(sredniaObr)}</strong></div>
                    <div className="war-rank-stat"><span>Ostatnie 5 wpisów</span><strong>{forma?formatWarDamage(Math.round(forma.srednia)):"—"}</strong><small className={forma?.procent!=null?(forma.procent>=0?"war-positive":"war-negative"):""}>{forma?.procent!=null?(forma.procent>=0?"+":"")+forma.procent.toFixed(1)+"%":"—"}</small></div>
                    <div className="war-rank-stat"><span>Zdjęte tarcze</span><strong>{g.tarczeLacznie}</strong><small>Śr. {sredniaTarcz}</small></div>
                    <div className="war-rank-stat war-rank-level"><span>Poziom / progres</span><strong>{lvlEnd!=null?"L"+lvlEnd:"—"} {levelDelta!==null&&<em className="war-positive">{levelDelta>0?"+":""}{levelDelta}{levelProvisional(g.levelStats)?"*":""}</em>}</strong><small style={{gridColumn:"1/-1",overflowWrap:"anywhere"}}>{levelStatsNote(g.levelStats)}</small></div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div></details>

      {/* Głęboka analiza AI — tylko admin */}
      {isAdmin && !readonly && (
        <details className="war-section"><summary>🔎 Raport wywiadu AI <small>Administracja</small></summary><div className="war-content">
          <div style={{ fontSize: 10, color: "var(--family-muted,#666)", marginBottom: 10, lineHeight: 1.5 }}>
            Analiza na podstawie statystyk walk (z naciskiem na ⭐ ważne walki), kart posiadanych/duplikatów i zamkniętych talii. Wytypuje osoby najbardziej odstające od reszty i oceni kto gra dla drużyny.
          </div>

          {!analizaAI ? (
            <button onClick={generujAnalizeAI} disabled={analizaLadowanie} style={{
              width: "100%", padding: 12, borderRadius: 8, cursor: analizaLadowanie ? "not-allowed" : "pointer",
              background: analizaLadowanie ? "rgba(255,255,255,0.05)" : "linear-gradient(135deg,#7c3aed,#c084fc)",
              border: "none", color: analizaLadowanie ? "var(--family-muted,#666)" : "#fff", fontSize: 13, fontWeight: "bold",
            }}>
              {analizaLadowanie ? "⏳ Analizuję sezon..." : "🔎 Wygeneruj głęboką analizę"}
            </button>
          ) : (
            <div style={{ background: "rgba(124,58,237,0.06)", border: "1px solid #7c3aed44", borderRadius: 10, padding: 14 }}>
              <div style={{ fontSize: 12, color: "var(--family-ink,#ddd)", lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{analizaAI}</div>
              <button onClick={() => { setAnalizaAI(""); }} style={{
                marginTop: 10, padding: "6px 12px", background: "rgba(192,132,252,0.1)",
                border: "1px solid #c084fc44", borderRadius: 6, color: "#c084fc", cursor: "pointer", fontSize: 11,
              }}>↺ Wygeneruj ponownie</button>
            </div>
          )}
        </div></details>
      )}
      </>}
    </div>
  );
}


// Eksporty pomocnicze dla widoku porównania gangów (GangiView.js)
export { wolajGeminiObraz, nastepnyKlucz, obliczPodsumowanieSezonu, obliczDaneKartowe };
