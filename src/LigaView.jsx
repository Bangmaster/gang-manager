import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {warsawDay} from "./calendarEvents.mjs";
import {withProtectedOperation,setBattleDraft} from "./versionGuard";
import {odczytajScreenyLigi} from "./ligaOcr";
import {gangusRadzi,epitafium} from "./gangus.mjs";
import {podsumowanieSezonu,sezonyLigi,DZIELNICE,odmiana,aktywnySezon,przygotujImport,kontrolaTabeli,gangiDoTerminarza,koniecZOdliczania,znajdzGang,naszId,zamkniecieSezonu,walkiDlaSezonu,sezonyArchiwum,historiaRywala,tabelaDnia,dniTabel,sytuacja,nastepnaWalka,nastepnyNumer,nazwaWalkiZLigi,niepowiazaneNazwy,kluczGangu,etykietaDnia,dataPl,korony} from "./liga.mjs";
import {naglowekWalki} from "./walkiPresentation";
import {kontrolaZwiadu,ostatniZwiad,skrotZwiadu} from "./ligaZwiad.mjs";
import {zHistoria,pytaniaGangi,wolneGangi} from "./ligaHistoria.mjs";
import {ZwiadSzkic,SekcjaZwiad} from "./LigaZwiad";
import "./liga.css";

const zegar=new Intl.DateTimeFormat("pl-PL",{timeZone:"Europe/Warsaw",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
export const godzinaWarszawa=ts=>zegar.format(new Date(ts));

export function useLiga(subscribe){
 const [stan,setStan]=useState({dane:null,gotowe:false,blad:null});
 useEffect(()=>{
  if(!subscribe)return undefined;
  let zywe=true;
  const stop=subscribe((dane,gotowe)=>{if(zywe)setStan({dane,gotowe:gotowe===true,blad:null});},e=>{if(zywe)setStan(s=>({...s,gotowe:false,blad:e?.message||"Nie udało się wczytać Ligi."}));});
  return()=>{zywe=false;stop?.();};
 },[subscribe]);
 return stan;
}
// Everything the cards need, computed once from the league document and saved battles.
export function obrazLigi(dane,walki,teraz,archiwum){
 const s=aktywnySezon(dane),x=s?sytuacja(s):null;if(!s||!x)return null;
 const dzis=warsawDay(teraz),zamkniety=zamkniecieSezonu(s,archiwum,warsawDay,dzis),widok=zHistoria(dane);
 if(zamkniety)return {s,x,dzis,widok,zamkniety,mecz:null,rywal:null,historia:[],zwiad:null,porady:[]};
 const mecz=nastepnaWalka(s,walki,warsawDay,teraz);
 const rywal=mecz?x.tabela.find(g=>g.id===mecz.rywal)||{id:mecz.rywal,nazwa:s.gangi[mecz.rywal].nazwa}:null;
 const historia=mecz?historiaRywala(dane,dane.aktywny,mecz.rywal,walki,archiwum,warsawDay,mecz.dzien):[];
 const ostatniDzien=Object.keys(s.mecze).sort().reverse().find(d=>d<=dzis&&s.mecze[d].wynik&&Date.parse(dzis)-Date.parse(d)<=2*86400000);
 const ostatni=ostatniDzien?s.mecze[ostatniDzien]:null;
 const zwiad=mecz?ostatniZwiad(widok,mecz.rywal):null;
 return {s,x,dzis,widok,zamkniety,mecz,rywal,historia,zwiad,porady:gangusRadzi({zwiad,sytuacja:x,mecz,rywal,historia,ostatni,ostatniRywal:ostatni?s.gangi[ostatni.rywal].nazwa:"",dzis,koniec:s.koniec})};
}

function GangusPortret(){
 return <svg className="liga-gangus-portret" viewBox="0 0 64 72" width="56" height="63" aria-hidden="true" focusable="false">
  <path d="M6 72c2-14 12-19 26-19s24 5 26 19z" fill="#2b2f3a"/><path d="M26 54l6 9 6-9z" fill="#e9e0cf"/><path d="M30 60h4l2 12h-8z" fill="#a4313a"/>
  <path d="M17 27c0 18 5 28 15 28s15-10 15-28z" fill="#d3a17a"/><path d="M18 40c2 11 7 16 14 16s12-5 14-16c-4 5-8 4-14 4s-10 1-14-4z" fill="#4a3324"/>
  <path d="M9 28C8 12 20 5 33 5s24 7 23 19c-8-3-14-2-24 0-9 2-15 4-23 4z" fill="#6b5a3c"/><path d="M7 29c12-7 34-10 49-5 2 3 1 5-2 5-15-2-29-1-43 4-3 1-5-1-4-4z" fill="#4c3f29"/>
  <path d="M22 33h7M35 33h7" stroke="#241a12" strokeWidth="3" strokeLinecap="round"/><path d="M34 46l17 4" stroke="#8a5a2c" strokeWidth="4" strokeLinecap="round"/><circle cx="52" cy="50" r="2.5" fill="#ff7a3c"/>
  <path d="M54 45c4-4-2-7 2-12" stroke="#b3aaa0" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
 </svg>;
}
export function Gangus({porady}){
 const [i,setI]=useState(0),p=porady[i%porady.length];
 return <section className="liga-ramka" aria-label="Gangus radzi"><div className="liga-gangus">
  <GangusPortret/>
  <div><h3>Gangus radzi</h3><p aria-live="polite">{p.tekst}</p>
   <div className="liga-gangus-dol"><small>{p.zrodlo}</small>{porady.length>1&&<button type="button" onClick={()=>setI(v=>(v+1)%porady.length)}>Gadaj dalej</button>}</div>
  </div>
 </div></section>;
}
const opisWyniku=h=>(h.wygrana===true?"wygrana":h.wygrana===false?"przegrana":"remis")+(h.wynik?" "+h.wynik.join(":"):"")+", "+dataPl(h.dzien)+(h.sezon?", sezon "+h.sezon:"");
const bilans=historia=>historia.filter(h=>h.wygrana===true).length+" W, "+historia.filter(h=>h.wygrana===false).length+" P";
export function KartaRywala({obraz,tekst=true}){
 const {x,dzis,mecz,rywal,historia,zwiad,porady}=obraz,my=x.my,h=historia.at(-1);
 const strona=(g,opis,klasa)=><div className={klasa}><small>{opis}</small><strong>{g.nazwa}</strong><span>{g.poz?"#"+g.poz+", "+korony(g.kor)+", "+g.pkt+" pkt":"brak w ostatniej tabeli"}</span></div>;
 return <><div className="liga-duel">{strona(my,"My","liga-my")}{strona(rywal,"Rywal","liga-rywal")}</div>
  <dl className="liga-fakty"><div><dt>Kiedy</dt><dd>{etykietaDnia(mecz.dzien,dzis)}{mecz.godz?", "+mecz.godz:""}</dd></div>
   <div><dt>Poprzedni mecz</dt><dd className={h?.wygrana===true?"liga-w":h?.wygrana===false?"liga-p":undefined}>{h?opisWyniku(h):"brak w historii"}</dd></div>
   {historia.length>1&&<div><dt>Nasze mecze</dt><dd>{bilans(historia)}</dd></div>}
   {tekst&&zwiad&&<div><dt>Zwiad</dt><dd>{skrotZwiadu(zwiad)}</dd></div>}</dl>
  {tekst&&<p className="liga-cytat">{(porady.find(p=>["slabszy","mocniejszy","rowny"].includes(p.id))||porady[0]).tekst}</p>}</>;
}
// Small card above the WALKI tabs, visible to every member.
export function LigaSkrot({dane,walki,archiwum,onOpen,clock=Date.now}){
 const obraz=useMemo(()=>obrazLigi(dane,walki,clock(),archiwum),[dane,walki,archiwum,clock]);
 if(!obraz?.mecz)return null;
 return <section className="liga liga-skrot" aria-label="Następna walka"><div className="liga-ramka">
  <header><h3>Następna walka</h3><button type="button" aria-label="Otwórz Ligę" onClick={onOpen}>Liga</button></header><KartaRywala obraz={obraz}/>
 </div></section>;
}
// Opponent and number for the battle form. The text field below stays the single source of the name.
export function RywalWalki({dane,walki,nazwa,setNazwa,sugestia,disabled,turniej=false,setTurniej,zamkniety=false}){
 const [obcy,setObcy]=useState(""),[spoza,setSpoza]=useState(true);
 useEffect(()=>{if(!turniej)setSpoza(true);if(!turniej||!nazwa)setObcy("");},[turniej,nazwa]);
 const s=aktywnySezon(dane);if(!s)return null;
 if(zamkniety)return <p className="liga liga-formularz liga-czeka">Sezon {s.numer} zamknięty. Wgraj w Lidze RANKING i BITWY nowego sezonu, a podpowiem rywala i numer walki.</p>;
 const n=naglowekWalki(nazwa),gang=n.przeciwnik?znajdzGang(s,n.przeciwnik):null,numer=n.numer||String(sugestia?.numer??nastepnyNumer(walki));
 const lista=Object.entries(s.gangi).filter(([,g])=>!g.nasz).map(([id,g])=>({id,nazwa:g.nazwa})),x=sytuacja(s);
 const poz=id=>x?.tabela.find(g=>g.id===id)?.poz??999;lista.sort((a,b)=>poz(a.id)-poz(b.id));
 const wiersz=gang?x?.tabela.find(g=>g.id===gang):null;
 return <div className="liga liga-formularz">
  <label className="liga-przelacznik"><input type="checkbox" checked={turniej} disabled={disabled} onChange={e=>setTurniej(e.target.checked)}/>Walka turniejowa</label>
  <div className="liga-pola">
   <label>Rywal<select aria-label="Rywal" value={turniej&&spoza?"obcy":gang||""} disabled={disabled} onChange={e=>{const v=e.target.value;if(v==="obcy"){setSpoza(true);setNazwa("");return;}setSpoza(false);if(v)setNazwa(nazwaWalkiZLigi(s.gangi[v].nazwa,numer));}}><option value="">{n.przeciwnik?"Wpisany ręcznie":"Wybierz…"}</option>{lista.map(g=><option key={g.id} value={g.id}>{poz(g.id)<999?"#"+poz(g.id)+" ":""}{g.nazwa}</option>)}{turniej&&<option value="obcy">Gang spoza ligi</option>}</select></label>
   <label>Numer walki<input inputMode="numeric" value={numer} disabled={disabled||(turniej&&spoza?!n.przeciwnik:!gang)} onChange={e=>{const v=e.target.value.replace(/\D/g,"").slice(0,4);if(v)setNazwa(nazwaWalkiZLigi(turniej&&spoza?n.przeciwnik:s.gangi[gang].nazwa,v));}}/></label>
  </div>
  {turniej&&spoza&&<label className="liga-obcy">Nazwa gangu z turnieju<input value={obcy} disabled={disabled} maxLength={80} onChange={e=>{const v=e.target.value;setObcy(v);setNazwa(v.trim()?nazwaWalkiZLigi(v.trim(),numer):"");}}/></label>}
  {turniej?<small>Walka turniejowa nie liczy się do ligi.</small>:wiersz?<small>#{wiersz.poz} w lidze, {korony(wiersz.kor)}, {wiersz.pkt} pkt</small>:sugestia&&!nazwa.trim()?<small>Do dodania: {s.gangi[sugestia.rywal].nazwa}, walka {sugestia.numer}. Nazwa wstawi się po wybraniu screenów.</small>:null}
 </div>;
}
const zrodla={eliminacja:"wyliczony z pozostałych par",podobna:"podobna nazwa, sprawdź"};
function PodgladImportu({szkic,setSzkic,liga,zamkniety,onDate,onNumer,onSave,onCancel,zapis,dzis}){
 const [edycja,setEdycja]=useState(null);
 const s=szkic.numer?liga.sezony[String(szkic.numer)]||null:null,nowy=!Object.keys(s?.gangi||{}).length,widok=useMemo(()=>szkic.numer?zHistoria(liga,String(szkic.numer)):null,[liga,szkic.numer]);
 const dawne=nowy&&szkic.numer?new Set(Object.values(liga.sezony).filter(o=>o.numer<szkic.numer).flatMap(o=>Object.values(o.gangi).filter(g=>!g.nasz).flatMap(g=>g.klucze))):null,znani=dawne?.size?szkic.ranking.filter(w=>dawne.has(kluczGangu(w.nazwa))).length:0;
 const kontrola=szkic.ranking.length?kontrolaTabeli(szkic.ranking,s,szkic.dzien):{blokady:[],uwagi:[]};
 const gangi=gangiDoTerminarza(s,szkic.ranking),rywale=gangi.filter(g=>!g.nasz);
 const zmien=(i,v)=>setSzkic(d=>({...d,ranking:d.ranking.map((w,j)=>j===i?{...w,...v}:w)}));
 const mecz=(i,v)=>setSzkic(d=>({...d,mecze:v?d.mecze.map((m,j)=>j===i?{...m,...v}:m):d.mecze.filter((_,j)=>j!==i)}));
 const zwiady=szkic.zwiady||[],zwiad=(i,v)=>setSzkic(d=>({...d,zwiady:v?d.zwiady.map((z,j)=>j===i?{...z,...v}:z):d.zwiady.filter((_,j)=>j!==i)}));
 const kontrole=zwiady.map(z=>kontrolaZwiadu(z,s,widok)),podwojny=zwiady.some((z,i)=>z.gang&&zwiady.some((y,j)=>j<i&&y.gang===z.gang&&y.dzien===z.dzien));
 const zajete=new Set(szkic.ranking.map(w=>w.id)),blokady=[...(!szkic.numer?["Podaj numer sezonu."]:[]),...kontrola.blokady,...szkic.mecze.filter(m=>!m.rywal).map(m=>"Wybierz rywala na "+dataPl(m.dzien)+"."),...kontrole.flatMap(k=>k.blokady),...(podwojny?["Dwa zwiady jednego gangu mają tę samą datę."]:[])];
 const uwagi=[...(zamkniety&&szkic.numer===Number(liga.aktywny)?["To screeny zamkniętego sezonu "+szkic.numer+". Uzupełnią go w Archiwum, nowy sezon się od nich nie zacznie."]:[]),...szkic.uwagi,...kontrola.uwagi,...kontrole.flatMap(k=>k.blokady.length?[]:k.uwagi)],puste=!szkic.ranking.length&&!szkic.mecze.length&&!zwiady.length;
 const liczba=v=>v===""?null:Number(v);
 return <section className="liga-ramka liga-import" aria-label="Sprawdź odczyt">
  <header><h3>Sprawdź przed zapisem</h3><span>{szkic.numer?"Sezon "+szkic.numer:""}</span></header>
  <div className="liga-pola">
   <label>Data screenów<input type="date" value={szkic.dzien} max={dzis} disabled={zapis} onChange={e=>{if(e.target.value&&e.target.value<=dzis)onDate(e.target.value);}}/></label>
   {szkic.brakNumeru&&<label>Numer sezonu<input inputMode="numeric" defaultValue={szkic.numer||""} disabled={zapis} onBlur={e=>onNumer(Number(e.target.value.replace(/\D/g,""))||null)}/></label>}
  </div>
  {szkic.bledy.map((b,i)=><p key={i} role="alert" className="liga-blad">{b}</p>)}
  {znani>0&&<p className="liga-ok liga-zwiad-opis">Nowy sezon. Gangi znane z poprzednich: {znani}. Stare zwiady i mecze podepną się same.</p>}
  {szkic.ranking.length>0&&<><h4>Ranking, {szkic.ranking.length} gangów</h4>
   <ol className="liga-wiersze">{szkic.ranking.map((w,i)=>{
    const znany=s?.gangi?.[w.id],nasz=znany?.nasz||(!naszId(s)&&w.nasz);
    return <li key={i} className={nasz?"liga-nasz":undefined}>
     <div className="liga-odczyt"><b>#{w.poz??"?"}</b><span>{w.nazwa||"?"}</span><em>{w.kor??"?"}</em><em>{w.pkt??"?"}</em><button type="button" disabled={zapis} aria-expanded={edycja===i} aria-label={"Popraw "+(w.nazwa||"wiersz "+(i+1))} onClick={()=>setEdycja(edycja===i?null:i)}>{edycja===i?"Gotowe":"Popraw"}</button></div>
     {edycja===i&&<div className="liga-pola liga-edycja">
      <label>Nazwa<input value={w.nazwa} onChange={e=>zmien(i,{nazwa:e.target.value,...(!nowy?{id:znajdzGang(s,e.target.value)||w.id}:{})})}/></label>
      {[["poz","Miejsce"],["kor","Korony"],["pkt","Punkty"]].map(([k,l])=><label key={k}>{l}<input inputMode="numeric" value={w[k]??""} onChange={e=>zmien(i,{[k]:liczba(e.target.value.replace(/\D/g,"").slice(0,6))})}/></label>)}
      <button type="button" onClick={()=>{setSzkic(d=>({...d,ranking:d.ranking.filter((_,j)=>j!==i)}));setEdycja(null);}}>Usuń wiersz</button>
     </div>}
     {!w.id&&<div className="liga-pytanie">
      {w.propozycja?<><p>{w.powod==="brakujacy"?"Nowa nazwa":"Inny zapis nazwy"}. Czy to {w.powod==="brakujacy"?"dawne ":""}<b>{s.gangi[w.propozycja].nazwa}</b>?</p><button type="button" className="liga-glowny" onClick={()=>zmien(i,{id:w.propozycja})}>Tak, to ten gang</button></>:<p>Nie znam tej nazwy. Który to gang?</p>}
      <label>Wybierz z listy<select value="" onChange={e=>zmien(i,{id:e.target.value})}><option value="" disabled>Wybierz…</option>{Object.entries(s?.gangi||{}).filter(([id])=>!zajete.has(id)).map(([id,g])=><option key={id} value={id}>{g.nazwa}</option>)}<option value={"nowy:"+i}>To zupełnie nowy gang</option></select></label>
     </div>}
    </li>;})}</ol>
   {!naszId(s)&&szkic.ranking.filter(w=>w.nasz).length!==1&&<label className="liga-pole">Nasz gang<select value="" onChange={e=>setSzkic(d=>({...d,ranking:d.ranking.map((w,j)=>({...w,nasz:String(j)===e.target.value}))}))}><option value="" disabled>Wybierz…</option>{szkic.ranking.map((w,i)=><option key={i} value={i}>{w.nazwa}</option>)}</select></label>}
  </>}
  {szkic.mecze.length>0&&<><h4>Nasze walki</h4><ul className="liga-mecze">{szkic.mecze.map((m,i)=><li key={m.dzien}>
   <b>{dataPl(m.dzien)}{m.godz?", "+m.godz:""}</b>
   <label><span className="liga-ukryte">Rywal {dataPl(m.dzien)}</span><select value={m.rywal||""} disabled={zapis} onChange={e=>mecz(i,{rywal:e.target.value,zrodlo:null})}><option value="" disabled>{m.nazwa||"Wybierz rywala…"}</option>{rywale.map(g=><option key={g.id} value={g.id}>{g.nazwa}</option>)}</select></label>
   {m.wynik&&<strong className={m.wynik[0]>m.wynik[1]?"liga-w":"liga-p"}>{m.wynik.join(":")}</strong>}
   <button type="button" disabled={zapis} aria-label={"Pomiń walkę "+dataPl(m.dzien)} onClick={()=>mecz(i,null)}>Pomiń</button>
   {zrodla[m.zrodlo]&&<small>{zrodla[m.zrodlo]}</small>}
  </li>)}</ul></>}
  {zwiady.map((z,i)=><ZwiadSzkic key={z.nazwa+"|"+z.nazwaRywala} z={z} s={s} widok={widok} rywale={rywale} dzis={dzis} zapis={zapis} onChange={v=>zwiad(i,v)} onRemove={()=>zwiad(i,null)}/>)}
  {blokady.length>0&&<ul className="liga-blokady" aria-label="Do uzupełnienia">{blokady.slice(0,6).map((b,i)=><li key={i}>{b}</li>)}</ul>}
  {uwagi.length>0&&<ul className="liga-uwagi" aria-label="Sprawdź ze screenem">{uwagi.slice(0,6).map((b,i)=><li key={i}>{b}</li>)}</ul>}
  <div className="liga-akcje"><button type="button" className="liga-glowny" disabled={zapis||puste||blokady.length>0} onClick={onSave}>{zapis?"Zapisuję…":uwagi.length?"Sprawdzone, zapisz":"Zapisz"}</button><button type="button" disabled={zapis} onClick={onCancel}>Odrzuć</button></div>
 </section>;
}
// Gangs known from earlier seasons: one question for a similar name, a hand-made link for a renamed gang.
function ZnaniRywale({dane,widok,sezon,rev,onSave}){
 const [busy,setBusy]=useState(false),[blad,setBlad]=useState(""),[lista,setLista]=useState(false);
 const s=dane.sezony[sezon],linki=widok?.linki,wolne=useMemo(()=>linki?wolneGangi(dane,sezon,linki):[],[dane,sezon,linki]),pytania=useMemo(()=>linki?pytaniaGangi(dane,sezon,linki):[],[dane,sezon,linki]);
 if(!linki)return null;
 const gangi=Object.entries(s.gangi).filter(([,g])=>!g.nasz).map(([id,g])=>({id,nazwa:g.nazwa,linki:linki[id]||[],nowy:!!s.nowi?.includes(id)})).sort((a,b)=>a.nazwa.localeCompare(b.nazwa));
 const wyslij=async r=>{if(busy)return;setBusy(true);setBlad("");try{await onSave({rev,sezon,...r});}catch(e){setBlad(e.message||"Nie zapisano.");}finally{setBusy(false);}};
 return <section className="liga-ramka" aria-label="Znani z poprzednich sezonów"><header><h3>Znani z poprzednich sezonów</h3><span>{gangi.filter(g=>g.linki.length).length} z {gangi.length}</span></header>
  {pytania.map(p=><div key={p.gang} className="liga-pytanie"><p>Czy <b>{p.nazwa}</b> to <b>{p.stary.nazwa}</b> z sezonu {p.stary.sezon}?</p>
   <div className="liga-akcje"><button type="button" className="liga-glowny" disabled={busy} onClick={()=>wyslij({akcja:"polacz",gang:p.gang,nazwa:p.stary.nazwa})}>Tak, to oni</button><button type="button" disabled={busy} onClick={()=>wyslij({akcja:"nowy_gang",gang:p.gang})}>Nie</button></div></div>)}
  <button type="button" className="liga-zwin" aria-expanded={lista} onClick={()=>setLista(v=>!v)}>{lista?"Zwiń listę":"Sprawdź lub połącz ręcznie"}</button>
  {lista&&<ul className="liga-nazwy">{gangi.map(g=><li key={g.id} className={g.linki.length||g.nowy||!wolne.length?undefined:"liga-zmiana"}>
   <span><b>{g.nazwa}</b><small className="liga-blok">{g.linki.length?"sezon "+g.linki.map(l=>l.sezon).join(", "):g.nowy?"oznaczony jako nowy gang":"nie znam z wcześniejszych sezonów"}</small></span>
   {g.linki.length?<button type="button" disabled={busy} aria-label={"To nie ten gang: "+g.nazwa} onClick={()=>wyslij({akcja:"nowy_gang",gang:g.id})}>To nie oni</button>
   :g.nowy?<button type="button" disabled={busy} aria-label={"Cofnij: "+g.nazwa} onClick={()=>wyslij({akcja:"znany_gang",gang:g.id})}>Cofnij</button>
   :wolne.length>0&&<label>Zmienił nazwę? Wskaż dawną<select value="" disabled={busy} onChange={e=>wyslij({akcja:"polacz",gang:g.id,nazwa:e.target.value})}><option value="" disabled>Wybierz…</option>{wolne.map(w=><option key={w.sezon+w.id} value={w.nazwa}>{w.nazwa}, sezon {w.sezon}</option>)}</select></label>}
  </li>)}</ul>}
  {blad&&<p role="alert" className="liga-blad">{blad}</p>}
 </section>;
}
function NazwyRywali({s,sezon,rev,walki,onSave}){
 const [busy,setBusy]=useState(false),[blad,setBlad]=useState("");
 const obce=niepowiazaneNazwy(s,walki,warsawDay),dodatkowe=Object.entries(s.gangi).filter(([,g])=>!g.nasz).flatMap(([id,g])=>g.klucze.filter(k=>k!==kluczGangu(g.nazwa)).map(k=>({id,k,nazwa:g.nazwa})));
 const [otwarte,setOtwarte]=useState(false),[lista,setLista]=useState(false),[turnieje,setTurnieje]=useState(false),[edycja,setEdycja]=useState(null);
 const x=sytuacja(s),poz=id=>x?.tabela.find(g=>g.id===id)?.poz??999,gangi=Object.entries(s.gangi).sort((a,b)=>poz(a[0])-poz(b[0])),turniej=s.turniej||[];
 const wyslij=async r=>{if(busy)return;setBusy(true);setBlad("");try{await onSave({rev,sezon,...r});return true;}catch(e){setBlad(e.message||"Nie zapisano.");return false;}finally{setBusy(false);}};
 return <section className="liga-ramka" aria-label="Nazwy gangów"><header><h3>Nazwy gangów</h3>{obce.length>0&&<span>{obce.length} do połączenia</span>}</header>
  {obce.map(o=><div key={o.klucz} className="liga-pytanie"><p><b>{o.nazwa}</b>{o.walki.filter(Boolean).length?" (walka "+o.walki.filter(Boolean).join(", ")+")":""}. Gang z ligi czy z turnieju?</p>
   {o.propozycja&&<button type="button" className="liga-glowny" disabled={busy} onClick={()=>wyslij({akcja:"polacz",gang:o.propozycja,nazwa:o.nazwa})}>To {s.gangi[o.propozycja].nazwa}</button>}
   <label><span className="liga-ukryte">Gang dla {o.nazwa}</span><select value="" disabled={busy} onChange={e=>wyslij({akcja:"polacz",gang:e.target.value,nazwa:o.nazwa})}><option value="" disabled>Wybierz z listy…</option>{Object.entries(s.gangi).filter(([,g])=>!g.nasz).map(([id,g])=><option key={id} value={id}>{g.nazwa}</option>)}</select></label>
   <button type="button" disabled={busy} onClick={()=>wyslij({akcja:"turniej",nazwa:o.nazwa})}>Turniej, spoza ligi</button></div>)}
  <button type="button" className="liga-zwin" aria-expanded={lista} onClick={()=>{setLista(v=>!v);setEdycja(null);}}>{lista?"Zwiń nazwy gangów":"Zmień nazwy gangów ("+gangi.length+")"}</button>
  {lista&&<ul className="liga-nazwy">{gangi.map(([id,g])=>edycja?.id===id?<li key={id} className="liga-zmiana"><label>Nowa nazwa<input value={edycja.nazwa} maxLength={80} disabled={busy} onChange={e=>{setBlad("");setEdycja({id,nazwa:e.target.value});}}/></label>{blad&&<p role="alert" className="liga-blad">{blad}</p>}
    <div><button type="button" className="liga-glowny" disabled={busy||!edycja.nazwa.trim()||edycja.nazwa.trim()===g.nazwa} onClick={async()=>{if(await wyslij({akcja:"zmien",gang:id,nazwa:edycja.nazwa}))setEdycja(null);}}>Zapisz nazwę</button><button type="button" disabled={busy} onClick={()=>{setBlad("");setEdycja(null);}}>Anuluj</button></div></li>
   :<li key={id}><span>{poz(id)<999?"#"+poz(id)+" ":""}<b>{g.nazwa}</b></span><button type="button" disabled={busy} aria-label={"Zmień nazwę "+g.nazwa} onClick={()=>{setBlad("");setEdycja({id,nazwa:g.nazwa});}}>Zmień</button></li>)}</ul>}
  {turniej.length>0&&<><button type="button" className="liga-zwin" aria-expanded={turnieje} onClick={()=>setTurnieje(v=>!v)}>{turnieje?"Zwiń gangi z turniejów":"Gangi z turniejów ("+turniej.length+")"}</button>
   {turnieje&&<ul className="liga-nazwy">{turniej.map(t=><li key={t.k}><b>{t.nazwa}</b><button type="button" disabled={busy} aria-label={"To nie turniej: "+t.nazwa} onClick={()=>wyslij({akcja:"cofnij_turniej",nazwa:t.nazwa})}>Cofnij</button></li>)}</ul>}</>}
  {dodatkowe.length>0&&<><button type="button" className="liga-zwin" aria-expanded={otwarte} onClick={()=>setOtwarte(v=>!v)}>{otwarte?"Zwiń połączone nazwy":"Połączone nazwy ("+dodatkowe.length+")"}</button>
   {otwarte&&<ul className="liga-nazwy">{dodatkowe.map(d=><li key={d.id+d.k}><span>{d.k} → <b>{d.nazwa}</b></span><button type="button" disabled={busy} aria-label={"Odłącz "+d.k+" od "+d.nazwa} onClick={()=>wyslij({akcja:"odlacz",gang:d.id,nazwa:d.k})}>Odłącz</button></li>)}</ul>}</>}
  {blad&&!edycja&&<p role="alert" className="liga-blad">{blad}</p>}
 </section>;
}
const opisMeczu=m=>m.wynik.join(":")+" z "+m.nazwa+", "+dataPl(m.dzien);
export function tekstPodsumowania(p){
 return [(p.zakonczony?"🏁 Koniec sezonu ":"⏳ Sezon ")+p.numer+(p.nazwa?" "+p.nazwa:"")+(p.zakonczony?"":", stan na "+dataPl(p.dzien)),
  "Miejsce: #"+p.my.poz+" z "+p.ile,
  p.rundy===null?"Korony: "+p.my.kor:"Bilans: "+p.wygrane+" "+odmiana(p.wygrane,"wygrana","wygrane","wygranych")+", "+p.porazki+" "+odmiana(p.porazki,"porażka","porażki","porażek"),
  p.dzielnice?"Dzielnice: "+p.dzielnice[0]+" z "+p.dzielnice[1]:"Punkty: "+p.my.pkt,
  p.najlepsza&&"Najlepsza walka: "+opisMeczu(p.najlepsza),p.najgorsza&&"Najgorsza walka: "+opisMeczu(p.najgorsza),
  p.turnieje&&"Turnieje: "+p.turnieje.wygrane+" wygranych z "+p.turnieje.ile,"","Gangus: "+epitafium(p)].filter(v=>v||v==="").join("\n");
}
function TabelaLigi({s,tabela,cel}){
 return <table className="liga-tabela"><thead><tr><th scope="col">#</th><th scope="col">Gang</th><th scope="col">Korony</th><th scope="col">Punkty</th></tr></thead>
  <tbody>{tabela.map(g=><tr key={g.id} className={g.nasz?"liga-nasz":g.id===cel?"liga-cel":undefined}><td>{g.poz}</td><th scope="row">{g.nazwa}{s.gangi[g.id].dawne.length>0&&<small>dawniej {s.gangi[g.id].dawne.at(-1)}</small>}</th><td>{g.kor}</td><td>{g.pkt}</td></tr>)}</tbody></table>;
}
function Terminarz({s,tabela,dzis,cel}){
 return <ul className="liga-terminarz">{Object.keys(s.mecze).sort().map(d=>{const m=s.mecze[d],w=m.wynik,g=tabela.find(x=>x.id===m.rywal);return <li key={d} className={cel&&d===cel?"liga-cel":undefined}><span>{dzis?etykietaDnia(d,dzis):dataPl(d)}{m.godz&&!w?", "+m.godz:""}</span><b>{s.gangi[m.rywal].nazwa}</b>{w?<strong className={w[0]>w[1]?"liga-w":w[0]<w[1]?"liga-p":undefined}>{w.join(":")}</strong>:<span>{g?"#"+g.poz:""}</span>}</li>;})}</ul>;
}
function PodsumowanieSezonu({dane,walki,archiwum,dzis,staly=null}){
 const klucze=staly?[staly]:sezonyLigi(dane),[wybor,setWybor]=useState(null),klucz=staly||(klucze.includes(wybor)?wybor:dane.aktywny);
 const p=useMemo(()=>{const s=dane.sezony[klucz];return podsumowanieSezonu(dane,klucz,walkiDlaSezonu(s,walki,archiwum,warsawDay),warsawDay,dzis,!!zamkniecieSezonu(s,archiwum,warsawDay,dzis));},[dane,klucz,walki,archiwum,dzis]);
 const [kopia,setKopia]=useState(""),[tabela,setTabela]=useState(false);
 if(!p)return null;
 const kopiuj=async()=>{try{await navigator.clipboard.writeText(tekstPodsumowania(p));setKopia("Skopiowano.");}catch(_){setKopia("Telefon nie pozwolił skopiować tekstu.");}};
 const w=(l,v,klasa)=><div><dt>{l}</dt><dd className={klasa}>{v}</dd></div>,s=dane.sezony[klucz];
 return <section className="liga-ramka" aria-label="Podsumowanie sezonu"><header><h3>{p.zakonczony?"Koniec sezonu "+p.numer:"Sezon "+p.numer+" na razie"}</h3>
   {klucze.length>1&&<label><span className="liga-ukryte">Sezon podsumowania</span><select value={klucz} onChange={e=>{setWybor(e.target.value);setKopia("");setTabela(false);}}>{klucze.map(k=><option key={k} value={k}>Sezon {k}</option>)}</select></label>}</header>
  <div className="liga-wielkie"><strong>#{p.my.poz}</strong><span>miejsce na {p.ile}<small>{p.zakonczony&&!p.niepelny?"wynik końcowy":"stan z "+dataPl(p.dzien)}</small></span></div>
  <dl className="liga-fakty">
   {p.rundy===null?w("Korony",p.my.kor):w("Bilans",p.wygrane+" W, "+p.porazki+" P")}
   {p.dzielnice?w("Dzielnice",p.dzielnice[0]+" z "+p.dzielnice[1]+" ("+Math.round(p.dzielnice[0]/Math.max(1,p.dzielnice[1])*100)+"%)"):w("Punkty",p.my.pkt)}
   {p.miejsca&&p.miejsca.najwyzsze!==p.miejsca.najnizsze&&w("Zakres miejsc","od #"+p.miejsca.najwyzsze+" do #"+p.miejsca.najnizsze)}
   {p.najlepsza&&w("Najlepsza walka",opisMeczu(p.najlepsza),"liga-w")}{p.najgorsza&&w("Najgorsza walka",opisMeczu(p.najgorsza),"liga-p")}
   {p.turnieje&&w("Turnieje",p.turnieje.wygrane+" z "+p.turnieje.ile+" wygranych")}
  </dl>
  <p className="liga-cytat">{epitafium(p)}</p>
  {p.niepelny&&<p className="liga-przypis">Ostatni ranking jest z {dataPl(p.dzien)}, a koniec sezonu to {dataPl(s.koniec)}. Wgraj końcowy RANKING, jeśli go masz.</p>}
  {p.rundy!==null&&p.znane<p.rundy&&<p className="liga-przypis">{p.znane?"Znane wyniki walk: "+p.znane+" z "+p.rundy+". Tylko z nich wybieram najlepszą i najgorszą.":"Nie znam wyników pojedynczych walk tego sezonu."} Liczba dzielnic zakłada {DZIELNICE} na walkę.</p>}
  {!staly&&klucz!==dane.aktywny&&<><button type="button" className="liga-zwin" aria-expanded={tabela} onClick={()=>setTabela(v=>!v)}>{tabela?"Zwiń tabelę":"Pokaż tabelę sezonu "+p.numer}</button>
   {tabela&&<ol className="liga-wiersze liga-archiwum">{tabelaDnia(s,p.dzien).map(g=><li key={g.id} className={g.nasz?"liga-nasz":undefined}><div className="liga-odczyt"><b>#{g.poz}</b><span>{g.nazwa}</span><em>{g.kor}</em><em>{g.pkt}</em></div></li>)}</ol>}</>}
  <div className="liga-kopiuj"><button type="button" onClick={kopiuj}>Kopiuj na czat</button><span role="status">{kopia}</span></div>
 </section>;
}
// One closed league season for the WALKI archive: result first, details folded.
export function LigaArchiwum({dane,sezon,walki,archiwum,clock=Date.now}){
 const s=dane?.sezony?.[sezon],dzien=s?dniTabel(s).at(-1):null;if(!dzien)return null;
 const dzis=warsawDay(clock()),tabela=tabelaDnia(s,dzien),zwiady=Object.keys(s.zwiady||{}).filter(id=>s.gangi[id]).length;
 return <div className="liga liga-w-archiwum" role="group" aria-label={"Liga, sezon "+sezon}>
  <PodsumowanieSezonu dane={dane} walki={walki} archiwum={archiwum} dzis={dzis} staly={sezon}/>
  <details className="liga-ramka"><summary>Tabela z {dataPl(dzien)}</summary><TabelaLigi s={s} tabela={tabela}/></details>
  {Object.keys(s.mecze).length>0&&<details className="liga-ramka"><summary>Terminarz ({Object.keys(s.mecze).length})</summary><Terminarz s={s} tabela={tabela} dzis={null}/></details>}
  {zwiady>0&&<details className="liga-ramka liga-zwiady-archiwum"><summary>Zwiady ({zwiady} {odmiana(zwiady,"gang","gangi","gangów")})</summary><SekcjaZwiad s={s} sezon={sezon} rev={dane.rev} mecz={null} isAdmin={false}/></details>}
 </div>;
}
export const ligiWArchiwum=(dane,archiwum,teraz)=>dane?.aktywny?sezonyArchiwum(dane,archiwum,warsawDay,warsawDay(teraz)):[];
function StareRankingi({walki}){
 const stare=(walki||[]).flatMap(w=>w.ligSnapshots||[]).sort((a,b)=>new Date(b.data)-new Date(a.data));
 return stare.length?<details className="liga-ramka"><summary>Starsze rankingi ({stare.length})</summary>{stare.map(x=><div key={x.id}><h4>{x.nazwa}, {new Date(x.data).toLocaleDateString("pl-PL")}</h4><ol className="liga-wiersze">{(x.gangi||[]).map((g,i)=><li key={i}><div className="liga-odczyt"><b>#{g.pozycja}</b><span>{g.nazwa}</span><em>{g.wygrane}</em><em>{g.punkty}</em></div></li>)}</ol></div>)}</details>:null;
}
export default function LigaView({stan,walki,archiwum,onArchiwum,isAdmin,onSave,odczytaj=odczytajScreenyLigi,clock=Date.now}){
 const {dane,gotowe,blad}=stan,teraz=clock(),dzis=warsawDay(teraz);
 const obraz=useMemo(()=>obrazLigi(dane,walki,clock(),archiwum),[dane,walki,archiwum,clock]),zamkniety=!!obraz?.zamkniety;
 const [postep,setPostep]=useState(""),[szkic,setSzkic]=useState(null),[ekrany,setEkrany]=useState([]),[komunikat,setKomunikat]=useState(null),[zapis,setZapis]=useState(false),[dzien,setDzien]=useState(null);
 const plik=useRef(null),token=useRef({}),zywe=useRef(true);
 useEffect(()=>{zywe.current=true;return()=>{zywe.current=false;};},[]);
 useLayoutEffect(()=>{const t=token.current;setBattleDraft(t,!!szkic);return()=>setBattleDraft(t,false);},[szkic]);
 const przelicz=(lista,data,bledy=[],numer)=>{
  const wejscie=numer?lista.map(e=>({...e,sezon:numer})):lista,ts=clock();
  const koniec=data===warsawDay(ts)?koniecZOdliczania(wejscie.map(e=>e.koniec).find(Boolean),ts,warsawDay):null;
  const d=przygotujImport(dane,wejscie,data,koniec,zamkniety?null:dane.aktywny);
  setSzkic({...d,bledy:[...bledy,...d.bledy],brakNumeru:!lista.some(e=>e.sezon)&&(zamkniety||lista.some(e=>e.typ!=="obrazenia"))});
 };
 const wgraj=e=>{
  const pliki=Array.from(e.target.files||[]);e.target.value="";
  if(!pliki.length||postep||zapis||!gotowe)return;
  withProtectedOperation(async()=>{
   setKomunikat(null);setPostep("Czytam screeny");
   try{
    const {ekrany:nowe,bledy}=await odczytaj(pliki,t=>{if(zywe.current)setPostep(t);});
    if(!zywe.current)return;
    setEkrany(nowe);
    if(nowe.length)przelicz(nowe,dzis,bledy);else setKomunikat({zle:true,tekst:bledy.join(" ")||"Nie odczytano screenów."});
   }catch(x){if(zywe.current)setKomunikat({zle:true,tekst:x.message||"Nie odczytano screenów."});}
   finally{if(zywe.current)setPostep("");}
  });
 };
 const zapisz=()=>withProtectedOperation(async()=>{
  if(zapis||!szkic)return;setZapis(true);setKomunikat(null);
  try{await onSave(szkic);if(zywe.current){setSzkic(null);setEkrany([]);setDzien(null);setKomunikat({tekst:"Liga zapisana."});}}
  catch(x){if(zywe.current)setKomunikat({zle:true,tekst:"Nie zapisano. "+(x.message||"")});}
  finally{if(zywe.current)setZapis(false);}
 });
 const s=obraz?.s,dni=s?dniTabel(s).reverse():[],wybrany=dni.includes(dzien)?dzien:dni[0],tabela=s?tabelaDnia(s,wybrany):[];
 return <div className="liga">
  <div className="liga-gora"><div><h2>Liga</h2><small>{zamkniety?"Sezon "+s.numer+" zamknięty":s?"Sezon "+s.numer+(s.dywizja?", dywizja "+s.dywizja:"")+(s.koniec&&s.koniec>=dzis?", koniec "+dataPl(s.koniec):""):gotowe?"Brak danych":"Wczytuję…"}</small></div>
   {isAdmin&&!szkic&&<><input ref={plik} type="file" accept="image/*" multiple className="liga-ukryte" aria-label="Screeny ligi" tabIndex={-1} onChange={wgraj}/><button type="button" className="liga-glowny" disabled={!gotowe||!!postep} onClick={()=>plik.current?.click()}>{postep||"Wgraj screeny"}</button></>}</div>
  {blad&&<p role="alert" className="liga-blad">{blad}</p>}
  {komunikat&&<p role={komunikat.zle?"alert":"status"} className={komunikat.zle?"liga-blad":"liga-ok"}>{komunikat.tekst}</p>}
  {szkic&&<PodgladImportu szkic={szkic} setSzkic={setSzkic} liga={dane} zamkniety={zamkniety} dzis={dzis} zapis={zapis} onDate={d=>przelicz(ekrany,d,[],szkic.brakNumeru?szkic.numer:null)} onNumer={n=>przelicz(ekrany,szkic.dzien,[],n)} onSave={zapisz} onCancel={()=>{setSzkic(null);setEkrany([]);}}/>}
  {!obraz&&gotowe&&!szkic&&<section className="liga-ramka liga-pusto"><h3>Nie ma jeszcze tabeli</h3><p>{isAdmin?"Wgraj z gry screeny RANKING (cała tabela, zwykle dwa) i BITWY na kolejne dni. Możesz zaznaczyć wszystkie naraz.":"Zastępca lub admin musi wgrać screeny ligi."}</p></section>}
  {zamkniety&&!szkic&&<section className="liga-ramka liga-pusto" aria-label="Nowy sezon"><h3>Czekam na sezon {s.numer+1}</h3><p>{isAdmin?"Gdy ruszy w grze, wgraj RANKING i BITWY, a potem dodaj pierwszą walkę. Zwiady i mecze z sezonu "+s.numer+" podepną się do gangów, które znamy.":"Zastępca lub admin wgra tabelę, gdy nowy sezon ruszy w grze."}</p>{onArchiwum&&<button type="button" onClick={onArchiwum}>Liga {s.numer} w Archiwum</button>}</section>}
  {obraz?.mecz&&<section className="liga-ramka" aria-label="Następna walka"><header><h3>Następna walka</h3></header><KartaRywala obraz={obraz} tekst={false}/></section>}
  {s&&!zamkniety&&<SekcjaZwiad s={s} widok={obraz.widok} sezon={dane.aktywny} rev={dane.rev} mecz={obraz.mecz} isAdmin={isAdmin&&!szkic} onSave={onSave}/>}
  {obraz&&!zamkniety&&<Gangus porady={obraz.porady}/>}
  {obraz&&!zamkniety&&<section className="liga-ramka" aria-label="Tabela ligi"><header><h3>Tabela</h3>{dni.length>1?<label><span className="liga-ukryte">Dzień tabeli</span><select value={wybrany} onChange={e=>setDzien(e.target.value)}>{dni.map(d=><option key={d} value={d}>{etykietaDnia(d,dzis)}</option>)}</select></label>:<span>{etykietaDnia(wybrany,dzis)}</span>}</header>
   <TabelaLigi s={s} tabela={tabela} cel={obraz.mecz?.rywal}/>
   {obraz.x.wyzej&&<p className="liga-stopka">Do #{obraz.x.wyzej.poz}: {obraz.x.strata?korony(obraz.x.strata):"tyle samo koron"}{obraz.x.nizej?". Nad #"+obraz.x.nizej.poz+": "+(obraz.x.przewaga?korony(obraz.x.przewaga):"tyle samo koron"):""}.</p>}
  </section>}
  {s&&!zamkniety&&Object.keys(s.mecze).length>0&&<section className="liga-ramka" aria-label="Terminarz"><header><h3>Terminarz</h3></header><Terminarz s={s} tabela={obraz.x.tabela} dzis={dzis} cel={obraz.mecz?.dzien}/></section>}
  {s&&<PodsumowanieSezonu dane={dane} walki={walki} archiwum={archiwum} dzis={dzis}/>}
  {s&&isAdmin&&!szkic&&!zamkniety&&<ZnaniRywale dane={dane} widok={obraz.widok} sezon={dane.aktywny} rev={dane.rev} onSave={onSave}/>}
  {s&&isAdmin&&!szkic&&!zamkniety&&<NazwyRywali s={s} sezon={dane.aktywny} rev={dane.rev} walki={walki} onSave={onSave}/>}
  <StareRankingi walki={walki}/>
 </div>;
}
