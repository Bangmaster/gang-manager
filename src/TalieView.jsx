import React,{useEffect,useRef,useState} from "react";
import {ExtraRewardFields} from "./CircleControls";
import {rewardFields} from "./circleRewards.mjs";
import {celTaliiSezonowej,polaNagrodTalii,zapiszTalieSezonowa,resetEventAtomowo} from "./firebase";
import {withProtectedOperation} from "./versionGuard";
import {analyzeDeckStructure} from "./gemini";
import "./talieWyglad.css";

const ZLE_CELE=["nieprawidlowy","duplikat"];
const normalizuj=s=>String(s||"").toLowerCase().replace(/ł/g,"l").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
const poNumerze=talie=>[...talie].sort((a,b)=>(a.numer||99)-(b.numer||99));
const numerKregu=pole=>pole==="nagroda_amunicja"?1:Number(pole.split("_k")[1]);
const odmiana=(n,jeden,kilka,wiele)=>n===1?jeden:n%10>1&&n%10<5&&(n%100<12||n%100>14)?kilka:wiele;
const ileKart=n=>n+" "+odmiana(n,"karta","karty","kart");
const brakNagrody=v=>v===undefined||v===null||v==="";
// EVENT shows K1-K3 always and higher circles only when saved.
const nagrodyTalii=(talia,eventowy)=>rewardFields(talia).filter((p,i)=>!eventowy||i<3||!brakNagrody(talia[p])).map(p=>({k:"K"+numerKregu(p),ile:brakNagrody(talia[p])?"—":Number(talia[p]).toLocaleString("pl-PL")}));

const Strzalka=({gora})=><svg className="tl-kreska" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d={gora?"M2 8L6 4L10 8":"M2 4L6 8L10 4"}/></svg>;
const Krzyzyk=()=><svg className="tl-kreska" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2L12 12M12 2L2 12"/></svg>;
const klasaTypu=typ=>typ==="złota"?"tl-zlota":"tl-diamentowa";
const nazwaTypu=typ=>typ==="złota"?"Złota":"Diamentowa";
const innyTyp=typ=>typ==="złota"?"diamentowa":"złota";
const Znak=({typ,size=16})=><svg className={klasaTypu(typ)} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={typ==="złota"?"M12 2l3 6.600 7.200.8-5.400 4.800 1.500 7.100-6.300-3.600-6.300 3.600 1.500-7.100L1.800 9.400 9 8.600z":"M6 3h12l4 6-10 12L2 9z"}/></svg>;
const Ramka=({tytul,bok,children})=><section className="tl-ramka"><header><h3>{tytul}</h3>{bok}</header><div className="tl-tresc">{children}</div></section>;

function Pytanie({tytul,tresc,tak,onTak,onNie}){
 const ref=useRef(null);
 useEffect(()=>{ref.current?.scrollIntoView({block:"nearest"});},[]);
 return <div ref={ref} className="tl-pytanie" role="alertdialog" aria-label={tytul}><strong>{tytul}</strong>{tresc&&<span>{tresc}</span>}
  <div className="tl-dwa"><button type="button" className="tl-btn" onClick={onNie}>Zostaw</button><button type="button" className="tl-btn tl-usun tl-glowny" onClick={onTak}>{tak}</button></div></div>;
}

// Saves on leaving the field, and only when the value really changed.
function PoleLiczby({etykieta,opis,wartosc,onZapisz}){
 const bylo=brakNagrody(wartosc)?"":String(wartosc);
 return <label className="tl-pole">{etykieta}<input key={bylo} type="number" min="0" step="1" aria-label={opis} defaultValue={bylo} placeholder="brak" onBlur={e=>{
  const v=e.target.value;
  if(e.target.validity.badInput||(v!==""&&!/^\d+$/.test(v))){e.target.value=bylo;return;}
  if(v!==bylo&&onZapisz(v)===false)e.target.value=bylo;
 }}/></label>;
}

function WyborNumeru({talie,numer,onChange,disabled}){
 const numery=[...new Set(talie.map(t=>Number(t.numer)).filter(n=>Number.isSafeInteger(n)&&n>0))].sort((a,b)=>a-b);
 return <div className="tl-dwa tl-miejsce">
  <label className="tl-pole">Miejsce na liście<select aria-label="Wybierz istniejącą talię" disabled={disabled} value={numery.includes(Number(numer))?String(Number(numer)):""} onChange={e=>onChange(e.target.value)}>
   <option value="">Wybierz</option>
   {numery.map(n=>{const c=celTaliiSezonowej(talie,n);return <option key={n} value={n}>{n}, {c.typ==="pusta"?"do uzupełnienia":c.typ==="duplikat"?"powtórzony numer":c.talia?.nazwa||"zajęta"}</option>;})}
  </select></label>
  <label className="tl-pole">albo numer<input type="number" aria-label="Numer talii" min="1" step="1" disabled={disabled} value={numer} onChange={e=>onChange(e.target.value)} placeholder="np. 1"/></label>
 </div>;
}

function InfoMiejsca({cel,eventowy}){
 if(cel.typ==="nieprawidlowy")return null;
 if(cel.typ==="duplikat")return <div role="alert" className="tl-info tl-zle"><strong>Kilka talii ma ten numer.</strong> Zapis zablokowany, najpierw popraw numery.</div>;
 if(cel.typ==="nowa")return <div className="tl-info">Nie ma jeszcze talii nr {cel.numer}. Powstanie nowa.</div>;
 const pusta=cel.typ==="pusta";
 return <div className={"tl-info "+(pusta?"tl-ok":"tl-uwaga")}><strong>{pusta?"Miejsce nr "+cel.numer+" jest puste.":"Nr "+cel.numer+" zajmuje „"+(cel.talia.nazwa||"talia bez nazwy")+"”."}</strong> Nagrody zostają bez zmian:
  <div className="tl-nagrody-info">{nagrodyTalii(cel.talia,eventowy).map(n=><span key={n.k}>{n.k}: {n.ile}</span>)}</div></div>;
}

function NagrodyNowejTalii({wartosci,zmien,eventowy,disabled}){
 return <><div className="tl-trzy">{polaNagrodTalii.slice(0,eventowy?3:5).map((p,i)=><label key={p} className="tl-pole">{"K"+(i+1)}<input type="number" min="0" step="1" aria-label={"Nagroda K"+(i+1)} value={wartosci[p]??""} disabled={disabled} placeholder="brak" onChange={e=>zmien(p,e.target.value)}/></label>)}</div>
  {eventowy&&<ExtraRewardFields talia={wartosci} start={4} disabled={disabled} onSave={(p,v)=>zmien(p,v===""?"":Number(v))}/>}</>;
}

function useImport(importer){
 const [zapisuje,setZapisuje]=useState(false),[blad,setBlad]=useState("");
 const blokada=useRef(false);
 const importuj=async({cel,nowa,tryb,potwierdzono=false,eventowy=false,epoka})=>{
  if(blokada.current)return null;
  blokada.current=true;setZapisuje(true);setBlad("");
  try{return await withProtectedOperation(()=>importer({numer:cel.numer,nazwa:nowa.nazwa,karty:nowa.karty,id:nowa.id,noweNagrody:nowa,oczekiwana:cel.talia||null,tryb,potwierdzono,...(eventowy?{eventowy:true,oczekiwanyEvent:epoka}:{})}));}
  catch(e){setBlad("Nie zapisano talii: "+(e.message||"Spróbuj ponownie."));return null;}
  finally{blokada.current=false;setZapisuje(false);}
 };
 return {zapisuje,blad,setBlad,importuj};
}
const Blad=({children})=>children?<div role="alert" className="tl-info tl-zle" style={{marginBottom:12}}>{children}</div>:null;

// Deck from a screenshot. In TALIE EVENT it always writes to the event, in TALIE the admin may choose.
function TaliaZeScreena({talie,talieEvent,eventEpoch,tylkoEvent,importer,analizator,onZapisano,onZamknij}){
 const {zapisuje,blad,setBlad,importuj}=useImport(importer);
 const [czyta,setCzyta]=useState(false),[wynik,setWynik]=useState(null),[numer,setNumer]=useState(""),[eventowy,setEventowy]=useState(tylkoEvent),[nagrody,setNagrody]=useState({});
 const epoka=useRef(eventEpoch);
 const gdzie=eventowy?talieEvent:talie,cel=celTaliiSezonowej(gdzie,numer);
 const wgraj=async e=>{
  const plik=e.target.files?.[0];if(!plik)return;
  e.target.value="";epoka.current=eventEpoch;
  setCzyta(true);setWynik(null);setNumer("");setNagrody({});setBlad("");
  try{const r=await analizator(plik);if(r.sukces)setWynik(r.dane);else setBlad("Nie udało się odczytać screena: "+r.blad);}
  catch(error){setBlad("Nie udało się odczytać screena: "+(error.message||"spróbuj ponownie."));}
  finally{setCzyta(false);}
 };
 const wybierzRodzaj=v=>{setEventowy(v);setNumer("");setNagrody({});setBlad("");};
 const zmienTyp=i=>setWynik(w=>({...w,karty:w.karty.map((k,j)=>j===i?{...k,typ:innyTyp(k.typ)}:k)}));
 const zapisz=async()=>{
  if(!wynik||zapisuje||ZLE_CELE.includes(cel.typ))return;
  if(eventowy&&epoka.current!==eventEpoch){setBlad("Event zmienił się. Wczytaj screen ponownie.");return;}
  let potwierdzono=false;
  if(cel.typ==="zajeta"){
   if(normalizuj(cel.talia.nazwa)!==normalizuj(wynik.talia)){setBlad("Ten numer zajmuje inna talia. Wybierz właściwy numer.");return;}
   if(!window.confirm(`Talia nr ${cel.numer} „${cel.talia.nazwa}” już istnieje. Zastąpić listę kart? Nagrody pozostaną bez zmian.`))return;
   potwierdzono=true;
  }
  const id=(eventowy?"event_":"")+wynik.talia.toLowerCase().replace(/\s+/g,"_")+"_"+Date.now();
  const zapisana=await importuj({cel,nowa:{...nagrody,id,nazwa:wynik.talia,karty:wynik.karty.map(k=>({nazwa:k.nazwa,typ:eventowy?"diamentowa":k.typ}))},tryb:"ocr",potwierdzono,eventowy,epoka:epoka.current});
  if(zapisana)onZapisano(zapisana,eventowy);
 };
 const zlaLiczba=eventowy&&wynik&&wynik.karty.length!==9;
 return <div>
  <div className="tl-tytul"><h2>Talia ze screena</h2><button type="button" disabled={zapisuje} onClick={onZamknij}>Anuluj</button></div>
  <Ramka tytul="Screen">
   {wynik?<span>Odczytano: <strong className="tl-w">{wynik.talia}</strong>, {ileKart(wynik.karty.length)}</span>:<p>{czyta?"Czytam screen, chwila…":"Wgraj screen z ekranu talii w grze. Odczytamy nazwę i karty."}</p>}
   <label className={"tl-btn tl-plik"+(czyta||zapisuje?" tl-stop":wynik?"":" tl-glowny")}>{wynik?"Zmień screen":"Wybierz screen"}<input type="file" accept="image/*" aria-label="Screen talii" disabled={czyta||zapisuje} onChange={wgraj}/></label>
  </Ramka>
  {wynik&&<>
   <Ramka tytul="Gdzie zapisać">
    {!tylkoEvent&&<div className="tl-dwa" role="group" aria-label="Rodzaj talii">{[[false,"Zwykła"],[true,"EVENT"]].map(([v,napis])=><button key={napis} type="button" className="tl-btn" aria-pressed={eventowy===v} disabled={zapisuje} onClick={()=>wybierzRodzaj(v)}>{napis}</button>)}</div>}
    <WyborNumeru talie={gdzie} numer={numer} onChange={setNumer} disabled={zapisuje}/>
    <InfoMiejsca cel={cel} eventowy={eventowy}/>
    {cel.typ==="nowa"&&<NagrodyNowejTalii key={String(eventowy)} wartosci={nagrody} zmien={(p,v)=>setNagrody(n=>({...n,[p]:v}))} eventowy={eventowy} disabled={zapisuje}/>}
   </Ramka>
   <Ramka tytul="Sprawdź karty" bok={eventowy?<span className={zlaLiczba?"":"tl-w"}>{wynik.karty.length}/9</span>:<span>{wynik.karty.length}</span>}>
    {wynik.karty.map((k,i)=><div key={i} className="tl-sprawdz"><span>{k.nazwa}</span>{eventowy?<small className="tl-diamentowa">Diamentowa</small>:<button type="button" className={"tl-btn "+klasaTypu(k.typ)} aria-label={k.nazwa+": "+nazwaTypu(k.typ)+", zmień typ"} disabled={zapisuje} onClick={()=>zmienTyp(i)}><Znak typ={k.typ}/>{nazwaTypu(k.typ)}</button>}</div>)}
    {eventowy?<p>W evencie wszystkie karty są diamentowe.</p>:<p>Zły typ karty? Dotknij go, a się przełączy.</p>}
    {zlaLiczba&&<div role="alert" className="tl-info tl-uwaga">Odczytano {wynik.karty.length} z 9 kart. Wgraj pełny screen talii.</div>}
   </Ramka>
  </>}
  <Blad>{blad}</Blad>
  {wynik&&<button type="button" className="tl-btn tl-glowny" style={{width:"100%",minHeight:50}} disabled={zapisuje||ZLE_CELE.includes(cel.typ)||zlaLiczba} onClick={zapisz}>{zapisuje?"Zapisuję…":ZLE_CELE.includes(cel.typ)?"Wybierz numer talii":"Zapisz talię nr "+cel.numer}</button>}
 </div>;
}

function TaliaRecznie({talie,eventowy,eventEpoch,importer,onZapisano,onZamknij}){
 const {zapisuje,blad,importuj}=useImport(importer);
 const [nazwa,setNazwa]=useState(""),[numer,setNumer]=useState(""),[nagrody,setNagrody]=useState({});
 const cel=celTaliiSezonowej(talie,numer),stop=!nazwa.trim()||[...ZLE_CELE,"zajeta"].includes(cel.typ);
 const zapisz=async()=>{
  if(stop||zapisuje)return;
  const id=eventowy?"event_"+Date.now():nazwa.toLowerCase().replace(/\s+/g,"_")+"_"+Date.now();
  const zapisana=await importuj({cel,nowa:{...nagrody,nazwa,id,karty:[]},tryb:"recznie",eventowy,epoka:eventEpoch});
  if(zapisana)onZapisano(zapisana,eventowy);
 };
 return <div>
  <div className="tl-tytul"><h2>{eventowy?"Nowa talia EVENT":"Nowa talia"}</h2><button type="button" disabled={zapisuje} onClick={onZamknij}>Anuluj</button></div>
  <Ramka tytul="Nazwa i miejsce">
   <label className="tl-pole">Nazwa<input aria-label="Nazwa talii" value={nazwa} disabled={zapisuje} onChange={e=>setNazwa(e.target.value)} placeholder="Tak jak w grze"/></label>
   <WyborNumeru talie={talie} numer={numer} onChange={setNumer} disabled={zapisuje}/>
   <InfoMiejsca cel={cel} eventowy={eventowy}/>
   {cel.typ==="nowa"&&<NagrodyNowejTalii wartosci={nagrody} zmien={(p,v)=>setNagrody(n=>({...n,[p]:v}))} eventowy={eventowy} disabled={zapisuje}/>}
   <p>Karty dopiszesz zaraz po zapisaniu.</p>
  </Ramka>
  <Blad>{blad}</Blad>
  <button type="button" className="tl-btn tl-glowny" style={{width:"100%",minHeight:50}} disabled={zapisuje||stop} onClick={zapisz}>{zapisuje?"Zapisuję…":ZLE_CELE.includes(cel.typ)?"Wybierz numer talii":"Zapisz talię nr "+cel.numer}</button>
 </div>;
}

function NowaKarta({talia,eventowy,zmienKarty,disabled}){
 const [nazwa,setNazwa]=useState(""),[typ,setTyp]=useState(eventowy?"diamentowa":"złota"),[blad,setBlad]=useState("");
 const dodaj=()=>{
  const n=nazwa.trim();if(!n)return;
  if(talia.karty.some(k=>k.nazwa===n)){setBlad("Karta o tej nazwie już jest w talii.");return;}
  zmienKarty(karty=>[...karty,{nazwa:n,typ}]);setNazwa("");setBlad("");
 };
 return <>
  <div className="tl-edycja" style={{borderBottom:0,paddingBottom:0}}>
   <input className="tl-wpis" aria-label="Nazwa nowej karty" value={nazwa} disabled={disabled} placeholder="Nazwa nowej karty" onChange={e=>setNazwa(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")dodaj();}}/>
   {eventowy?<span/>:<button type="button" className="tl-btn tl-znak" aria-label={"Nowa karta: "+nazwaTypu(typ)+", zmień typ"} disabled={disabled} onClick={()=>setTyp(innyTyp)}><Znak typ={typ} size={20}/></button>}
   <button type="button" className="tl-btn" style={{padding:"8px 14px"}} disabled={disabled||!nazwa.trim()} onClick={dodaj}>Dodaj</button>
  </div>
  <Blad>{blad}</Blad>
  {eventowy&&!talia.karty.length&&<button type="button" className="tl-btn" disabled={disabled} onClick={()=>zmienKarty(()=>Array.from({length:9},(_,i)=>({nazwa:"Karta "+(i+1),typ:"diamentowa"})))}>Dodaj 9 pustych kart</button>}
 </>;
}

const SKUTEK="Gracze przestaną widzieć przy niej zaznaczenia „mam” i „duplikat”.";
function EdycjaJednej({talia,talie,zapisz,eventowy,pytanie,setPytanie}){
 const [blad,setBlad]=useState(""),[proba,setProba]=useState(0);
 const zmienTalie=f=>zapisz(talie.map(t=>t.id===talia.id?f(t):t));
 const zmienKarty=f=>zmienTalie(t=>({...t,karty:f(t.karty)}));
 const zapiszNagrode=(pole,v)=>zmienTalie(t=>{
  if(v!=="")return {...t,[pole]:Number(v)};
  if(pole==="nagroda_amunicja")return {...t,[pole]:0};
  const kopia={...t};delete kopia[pole];return kopia;
 });
 const zmienNumer=v=>{if(!Number(v))return false;zmienTalie(t=>({...t,numer:Number(v)}));};
 const nazwaZmieniona=(stara,pole)=>{
  const nowa=pole.value.trim();
  if(!nowa||nowa===stara){pole.value=stara;return;}
  if(talia.karty.some(k=>k.nazwa===nowa)){pole.value=stara;setBlad("Karta „"+nowa+"” już jest w tej talii.");return;}
  setBlad("");setPytanie({typ:"nazwa",karta:stara,nowa});
 };
 const zostaw=()=>{setPytanie(null);setProba(n=>n+1);};
 const stop=!!pytanie;
 // A question must not outlive its card or deck, otherwise it would lock the list.
 const znika=pytanie?.karta!==undefined&&!talia.karty.some(k=>k.nazwa===pytanie.karta);
 useEffect(()=>{if(znika)setPytanie(null);},[znika,setPytanie]);
 useEffect(()=>()=>setPytanie(null),[setPytanie]);
 return <div className="tl-tresc">
  <div className="tl-trzy">
   <PoleLiczby etykieta="Numer" opis="Numer talii" wartosc={talia.numer} onZapisz={zmienNumer}/>
   {polaNagrodTalii.slice(0,eventowy?3:5).map((p,i)=><PoleLiczby key={p} etykieta={"K"+(i+1)} opis={"Nagroda K"+(i+1)} wartosc={talia[p]} onZapisz={v=>zapiszNagrode(p,v)}/>)}
  </div>
  <ExtraRewardFields talia={talia} start={eventowy?4:6} onSave={zapiszNagrode}/>
  {!!talia.karty.length&&<p>{eventowy?"Wszystkie karty eventowe są diamentowe.":"Gwiazdka to złota karta, diament to diamentowa. Dotknij znaku, żeby zmienić."}</p>}
  {talia.karty.map(k=><React.Fragment key={k.nazwa+"#"+proba}>
   <div className="tl-edycja">
    {eventowy?<span>{k.nazwa}</span>:<input className="tl-wpis" aria-label={"Nazwa karty "+k.nazwa} defaultValue={k.nazwa} disabled={stop} onBlur={e=>nazwaZmieniona(k.nazwa,e.target)} onKeyDown={e=>{if(e.key==="Escape")e.target.value=k.nazwa;if(e.key==="Enter"||e.key==="Escape")e.target.blur();}}/>}
    {eventowy?<Znak typ="diamentowa" size={20}/>:<button type="button" className="tl-btn tl-znak" aria-label={k.nazwa+": "+nazwaTypu(k.typ)+", zmień typ"} disabled={stop} onClick={()=>zmienKarty(karty=>karty.map(x=>x.nazwa===k.nazwa?{...x,typ:innyTyp(x.typ)}:x))}><Znak typ={k.typ} size={20}/></button>}
    <button type="button" className="tl-btn tl-znak tl-usun" aria-label={"Usuń kartę "+k.nazwa} disabled={stop} onClick={()=>setPytanie({typ:"karta",karta:k.nazwa})}><Krzyzyk/></button>
   </div>
   {pytanie?.karta===k.nazwa&&(pytanie.typ==="karta"
    ?<Pytanie tytul={"Usunąć kartę „"+k.nazwa+"”?"} tresc={SKUTEK} tak="Usuń kartę" onNie={zostaw} onTak={()=>{zmienKarty(karty=>karty.filter(x=>x.nazwa!==k.nazwa));setPytanie(null);}}/>
    :<Pytanie tytul={"Zmienić na „"+pytanie.nowa+"”?"} tresc={SKUTEK+" Wrócą, gdy przywrócisz nazwę „"+k.nazwa+"”."} tak="Zmień nazwę" onNie={zostaw} onTak={()=>{zmienKarty(karty=>karty.map(x=>x.nazwa===k.nazwa?{...x,nazwa:pytanie.nowa}:x));setPytanie(null);}}/>)}
  </React.Fragment>)}
  <Blad>{blad}</Blad>
  {(!eventowy||talia.karty.length<9)&&<NowaKarta talia={talia} eventowy={eventowy} zmienKarty={zmienKarty} disabled={stop}/>}
  {pytanie?.typ==="talia"?<Pytanie tytul={"Usunąć talię „"+(talia.nazwa||"nr "+talia.numer)+"”?"} tresc="Zniknie razem z kartami i nagrodami." tak="Usuń talię" onNie={zostaw} onTak={()=>{zapisz(talie.filter(t=>t.id!==talia.id));setPytanie(null);}}/>
   :<button type="button" className="tl-btn tl-usun" disabled={stop} onClick={()=>setPytanie({typ:"talia"})}>Usuń całą talię</button>}
 </div>;
}

function ListaTalii({talie,zapisz,eventowy,otwarte,setOtwarte,edytowana,setEdytowana,pytanie,setPytanie}){
 const sorted=poNumerze(talie);
 // Until someone touches the list, the first deck is open.
 const czyOtwarta=(t,i)=>otwarte?otwarte.includes(t.id):i===0;
 const przelacz=(t,i)=>{
  const teraz=otwarte||(sorted[0]?[sorted[0].id]:[]),byla=czyOtwarta(t,i);
  setOtwarte(byla?teraz.filter(id=>id!==t.id):[...teraz,t.id]);
  if(byla&&edytowana===t.id)setEdytowana(null);
 };
 const stop=!!pytanie;
 return <>{sorted.map((t,i)=>{
  const otwarta=czyOtwarta(t,i),edycja=otwarta&&edytowana===t.id,ile=t.karty.length,pusta=!t.nazwa&&!ile,nagrody=nagrodyTalii(t,eventowy);
  const licznik=eventowy?ile+"/9":ileKart(ile);
  return <section key={t.id} className={"tl-talia"+(otwarta?"":" tl-zamknieta")}>
   <button type="button" className="tl-wiersz" aria-expanded={otwarta} aria-label={t.numer+". "+(t.nazwa||"Do uzupełnienia")+", "+licznik} disabled={stop} onClick={()=>przelacz(t,i)}>
    <span className="tl-nr">{t.numer}</span><span className={t.nazwa?"":"tl-puste"}>{t.nazwa||"Do uzupełnienia"}</span><small className={eventowy&&ile===9?"tl-w":""}>{licznik}</small><Strzalka gora={otwarta}/></button>
   {otwarta&&(edycja?<EdycjaJednej talia={t} talie={talie} zapisz={zapisz} eventowy={eventowy} pytanie={pytanie} setPytanie={setPytanie}/>:<div className="tl-tresc">
    <p>Nagrody za talię w kręgach</p>
    <div className="tl-kafle" style={{gridTemplateColumns:`repeat(${Math.min(nagrody.length,5)},minmax(0,1fr))`}}>{nagrody.map(n=><div key={n.k} className="tl-kafel"><small>{n.k}</small>{n.ile}</div>)}</div>
    {ile?<ul className="tl-karty">{t.karty.map((k,j)=><li key={j}><Znak typ={eventowy?"diamentowa":k.typ}/><span>{k.nazwa}</span>{eventowy?<small>{j+1}</small>:<small className={klasaTypu(k.typ)}>{nazwaTypu(k.typ)}</small>}</li>)}</ul>:<p>{pusta?"Puste miejsce. Dodaj talię ze screena albo ręcznie, nagrody zostaną.":"Nie ma jeszcze kart."}</p>}
   </div>)}
   {otwarta&&<div className="tl-tresc" style={{paddingTop:0}}><button type="button" className={"tl-btn"+(edycja?" tl-glowny":"")} disabled={stop} onClick={()=>setEdytowana(edycja?null:t.id)}>{edycja?"Gotowe":"Edytuj talię"}</button></div>}
  </section>;})}</>;
}

// State shared by both tabs: which view is on, which decks are open and the pending question.
function useWidokTalii(){
 const [tryb,setTryb]=useState("lista"),[otwarte,setOtwarte]=useState(null),[edytowana,setEdytowana]=useState(null),[pytanie,setPytanie]=useState(null),[komunikat,setKomunikat]=useState("");
 const otworz=nowy=>{setTryb(nowy);setEdytowana(null);setKomunikat("");};
 const poZapisie=(talia,tutaj,gdzie,reczna)=>{setTryb("lista");setKomunikat("Zapisano talię nr "+talia.numer+", „"+talia.nazwa+"”"+gdzie+".");if(tutaj){setOtwarte([talia.id]);setEdytowana(reczna?talia.id:null);}};
 return {tryb,otworz,poZapisie,pytanie,komunikat,setKomunikat,lista:{otwarte,setOtwarte,edytowana,setEdytowana,pytanie,setPytanie}};
}
const AkcjeTalii=({otworz,disabled})=><div className="tl-dwa tl-akcje"><button type="button" className="tl-btn tl-glowny" disabled={disabled} onClick={()=>otworz("screen")}>Dodaj ze screena</button><button type="button" className="tl-btn" disabled={disabled} onClick={()=>otworz("recznie")}>Dodaj ręcznie</button></div>;
const Komunikat=({children})=>children?<div role="status" className="tl-info tl-ok" style={{marginBottom:12}}>{children}</div>:null;

export function EdycjaTalii({talie,zapisz,talieEvent=[],eventEpoch="legacy",importer=zapiszTalieSezonowa,analizator=analyzeDeckStructure}){
 const {tryb,otworz,poZapisie,pytanie,komunikat,lista}=useWidokTalii();
 const kart=talie.reduce((n,t)=>n+t.karty.length,0);
 return <div className="tl-view">
  {tryb==="screen"?<TaliaZeScreena talie={talie} talieEvent={talieEvent} eventEpoch={eventEpoch} tylkoEvent={false} importer={importer} analizator={analizator} onZamknij={()=>otworz("lista")} onZapisano={(t,ev)=>poZapisie(t,!ev,ev?" w Taliach EVENT":"")}/>
  :tryb==="recznie"?<TaliaRecznie talie={talie} eventowy={false} importer={importer} onZamknij={()=>otworz("lista")} onZapisano={t=>poZapisie(t,true,"",true)}/>
  :<>
   <div className="tl-tytul"><h2>Talie</h2><span>{talie.length} {odmiana(talie.length,"talia","talie","talii")}, {ileKart(kart)}</span></div>
   <AkcjeTalii otworz={otworz} disabled={!!pytanie}/>
   <Komunikat>{komunikat}</Komunikat>
   <ListaTalii talie={talie} zapisz={zapisz} eventowy={false} {...lista}/>
   {!talie.length&&<div className="tl-info">Nie ma jeszcze żadnej talii.</div>}
  </>}
 </div>;
}

export function EdycjaTaliiEvent({talieEvent,zapisz,eventEpoch="legacy",resetEvent=resetEventAtomowo,importer=zapiszTalieSezonowa,analizator=analyzeDeckStructure}){
 const {tryb,otworz,poZapisie,pytanie,komunikat,setKomunikat,lista}=useWidokTalii();
 const [pomoc,setPomoc]=useState(false),[koniec,setKoniec]=useState(false),[backup,setBackup]=useState(false),[busy,setBusy]=useState(false),[blad,setBlad]=useState("");
 const lock=useRef(false);
 const resetuj=async()=>{
  if(lock.current||!backup)return;
  if(!window.confirm("Zakończyć bieżący event? Postępy kart eventowych i kręgi eventowe zostaną wyczyszczone. Bez historii eventów."))return;
  lock.current=true;setBusy(true);setBlad("");
  try{await withProtectedOperation(()=>resetEvent(eventEpoch,talieEvent));setKoniec(false);setBackup(false);setKomunikat("");lista.setOtwarte(null);lista.setEdytowana(null);}
  catch(e){setBlad("Nie wykonano resetu: "+e.message);}
  finally{lock.current=false;setBusy(false);}
 };
 const puste=talieEvent.length>0&&talieEvent.every(t=>!t.nazwa&&!t.karty?.length);
 return <div className="tl-view">
  {tryb==="screen"?<TaliaZeScreena talie={[]} talieEvent={talieEvent} eventEpoch={eventEpoch} tylkoEvent importer={importer} analizator={analizator} onZamknij={()=>otworz("lista")} onZapisano={t=>poZapisie(t,true,"")}/>
  :tryb==="recznie"?<TaliaRecznie talie={talieEvent} eventowy eventEpoch={eventEpoch} importer={importer} onZamknij={()=>otworz("lista")} onZapisano={t=>poZapisie(t,true,"",true)}/>
  :<fieldset className="tl-blok" disabled={busy}>
   <div className="tl-tytul"><h2>Talie <span className="tl-plakietka">EVENT</span></h2><button type="button" aria-expanded={pomoc} onClick={()=>setPomoc(p=>!p)}>{pomoc?"Ukryj pomoc":"Pomoc"}</button></div>
   {pomoc&&<ul className="tl-pomoc"><li>Te talie działają tylko w trybie EVENT, w zakładkach Dane i Generatory. Zwykłe talie są osobno.</li><li>Wszystkie karty eventowe są diamentowe.</li><li>Nagrody od K4 w górę wpisz tak, jak pokazuje gra. Progi kart w wyższych kręgach wymagają potwierdzenia.</li></ul>}
   <AkcjeTalii otworz={otworz} disabled={!!pytanie}/>
   <Komunikat>{komunikat||(puste?"Miejsca na nowy event są przygotowane. Numery i nagrody zachowane.":"")}</Komunikat>
   <ListaTalii talie={talieEvent} zapisz={zapisz} eventowy {...lista}/>
   {!talieEvent.length&&<div className="tl-info">Nie ma jeszcze talii eventowych. Dodaj pierwszą przyciskiem powyżej.</div>}
   {!!talieEvent.length&&<Ramka tytul="Koniec eventu">
    {koniec?<>
     <p>Wyczyścimy nazwy i karty eventowe, zaznaczenia graczy oraz kręgi eventowe (wrócą do K1). Numery i nagrody zostają. Zwykły sezon, GANGI i WALKI bez zmian. Historii eventów nie zapisujemy.</p>
     <p>Najpierw pobierz pełny backup w Narzędziach, zakończ aktywną wymianę eventową i dopilnuj, żeby nikt teraz nic nie zapisywał.</p>
     <label className="tl-zgoda"><input type="checkbox" checked={backup} onChange={e=>setBackup(e.target.checked)}/> Mam aktualną kopię zapasową</label>
     <Blad>{blad}</Blad>
     <div className="tl-dwa"><button type="button" className="tl-btn" onClick={()=>{setKoniec(false);setBackup(false);setBlad("");}}>Anuluj</button><button type="button" className="tl-btn tl-usun tl-glowny" disabled={!backup||busy} onClick={resetuj}>{busy?"Czyszczę…":"Wyczyść event"}</button></div>
    </>:<><p>Czyści karty i kręgi eventowe przed nowym eventem. Numery i nagrody zostają.</p><button type="button" className="tl-btn tl-usun" disabled={!!pytanie} onClick={()=>setKoniec(true)}>Zakończ event</button></>}
   </Ramka>}
  </fieldset>}
 </div>;
}
