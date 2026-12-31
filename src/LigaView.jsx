import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {warsawDay} from "./calendarEvents.mjs";
import {withProtectedOperation,setBattleDraft} from "./versionGuard";
import {odczytajScreenyLigi} from "./ligaOcr";
import {gangusRadzi,epitafium} from "./gangus.mjs";
import {podsumowanieSezonu,sezonyLigi,DZIELNICE,odmiana,aktywnySezon,przygotujImport,kontrolaTabeli,gangiDoTerminarza,koniecZOdliczania,znajdzGang,naszId,tabelaDnia,dniTabel,sytuacja,nastepnaWalka,historiaZ,nastepnyNumer,nazwaWalkiZLigi,niepowiazaneNazwy,kluczGangu,etykietaDnia,dataPl,korony} from "./liga.mjs";
import {naglowekWalki} from "./walkiPresentation";
import {kontrolaZwiadu,ostatniZwiad,skrotZwiadu} from "./ligaZwiad.mjs";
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
export function obrazLigi(dane,walki,teraz){
 const s=aktywnySezon(dane),x=s?sytuacja(s):null;if(!s||!x)return null;
 const dzis=warsawDay(teraz),mecz=nastepnaWalka(s,walki,warsawDay,teraz);
 const rywal=mecz?x.tabela.find(g=>g.id===mecz.rywal)||{id:mecz.rywal,nazwa:s.gangi[mecz.rywal].nazwa}:null;
 const historia=mecz?historiaZ(s,mecz.rywal,walki,warsawDay,mecz.dzien):[];
 const ostatniDzien=Object.keys(s.mecze).sort().reverse().find(d=>d<=dzis&&s.mecze[d].wynik&&Date.parse(dzis)-Date.parse(d)<=2*86400000);
 const ostatni=ostatniDzien?s.mecze[ostatniDzien]:null;
 const zwiad=mecz?ostatniZwiad(s,mecz.rywal):null;
 return {s,x,dzis,mecz,rywal,historia,zwiad,porady:gangusRadzi({zwiad,sytuacja:x,mecz,rywal,historia,ostatni,ostatniRywal:ostatni?s.gangi[ostatni.rywal].nazwa:"",dzis,koniec:s.koniec})};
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
const opisWyniku=h=>(h.wygrana===true?"wygrana":h.wygrana===false?"przegrana":"remis")+(h.wynik?" "+h.wynik.join(":"):"")+", "+dataPl(h.dzien);
export function KartaRywala({obraz,tekst=true}){
 const {x,dzis,mecz,rywal,historia,zwiad,porady}=obraz,my=x.my,h=historia.at(-1);
 const strona=(g,opis,klasa)=><div className={klasa}><small>{opis}</small><strong>{g.nazwa}</strong><span>{g.poz?"#"+g.poz+", "+korony(g.kor)+", "+g.pkt+" pkt":"brak w ostatniej tabeli"}</span></div>;
 return <><div className="liga-duel">{strona(my,"My","liga-my")}{strona(rywal,"Rywal","liga-rywal")}</div>
  <dl className="liga-fakty"><div><dt>Kiedy</dt><dd>{etykietaDnia(mecz.dzien,dzis)}{mecz.godz?", "+mecz.godz:""}</dd></div>
   <div><dt>Poprzedni mecz</dt><dd className={h?.wygrana===true?"liga-w":h?.wygrana===false?"liga-p":undefined}>{h?opisWyniku(h):"brak w historii"}</dd></div>
   {tekst&&zwiad&&<div><dt>Zwiad</dt><dd>{skrotZwiadu(zwiad)}</dd></div>}</dl>
  {tekst&&<p className="liga-cytat">{(porady.find(p=>["slabszy","mocniejszy","rowny"].includes(p.id))||porady[0]).tekst}</p>}</>;
}
// Small card above the WALKI tabs, visible to every member.
export function LigaSkrot({dane,walki,onOpen,clock=Date.now}){
 const obraz=useMemo(()=>obrazLigi(dane,walki,clock()),[dane,walki,clock]);
 if(!obraz?.mecz)return null;
 return <section className="liga liga-skrot" aria-label="Następna walka"><div className="liga-ramka">
  <header><h3>Następna walka</h3><button type="button" aria-label="Otwórz Ligę" onClick={onOpen}>Liga</button></header><KartaRywala obraz={obraz}/>
 </div></section>;
}
// Opponent and number for the battle form. The text field below stays the single source of the name.
export function RywalWalki({dane,walki,nazwa,setNazwa,sugestia,disabled,turniej=false,setTurniej}){
 const [obcy,setObcy]=useState(""),[spoza,setSpoza]=useState(true);
 useEffect(()=>{if(!turniej)setSpoza(true);if(!turniej||!nazwa)setObcy("");},[turniej,nazwa]);
 const s=aktywnySezon(dane);if(!s)return null;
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
function PodgladImportu({szkic,setSzkic,liga,onDate,onNumer,onSave,onCancel,zapis,dzis}){
 const [edycja,setEdycja]=useState(null);
 const s=szkic.numer?liga.sezony[String(szkic.numer)]||null:null,nowy=!Object.keys(s?.gangi||{}).length;
 const kontrola=szkic.ranking.length?kontrolaTabeli(szkic.ranking,s,szkic.dzien):{blokady:[],uwagi:[]};
 const gangi=gangiDoTerminarza(s,szkic.ranking),rywale=gangi.filter(g=>!g.nasz);
 const zmien=(i,v)=>setSzkic(d=>({...d,ranking:d.ranking.map((w,j)=>j===i?{...w,...v}:w)}));
 const mecz=(i,v)=>setSzkic(d=>({...d,mecze:v?d.mecze.map((m,j)=>j===i?{...m,...v}:m):d.mecze.filter((_,j)=>j!==i)}));
 const zwiady=szkic.zwiady||[],zwiad=(i,v)=>setSzkic(d=>({...d,zwiady:v?d.zwiady.map((z,j)=>j===i?{...z,...v}:z):d.zwiady.filter((_,j)=>j!==i)}));
 const kontrole=zwiady.map(z=>kontrolaZwiadu(z,s)),podwojny=zwiady.some((z,i)=>z.gang&&zwiady.some((y,j)=>j<i&&y.gang===z.gang&&y.dzien===z.dzien));
 const zajete=new Set(szkic.ranking.map(w=>w.id)),blokady=[...(!szkic.numer?["Podaj numer sezonu."]:[]),...kontrola.blokady,...szkic.mecze.filter(m=>!m.rywal).map(m=>"Wybierz rywala na "+dataPl(m.dzien)+"."),...kontrole.flatMap(k=>k.blokady),...(podwojny?["Dwa zwiady jednego gangu mają tę samą datę."]:[])];
 const uwagi=[...szkic.uwagi,...kontrola.uwagi,...kontrole.flatMap(k=>k.blokady.length?[]:k.uwagi)],puste=!szkic.ranking.length&&!szkic.mecze.length&&!zwiady.length;
 const liczba=v=>v===""?null:Number(v);
 return <section className="liga-ramka liga-import" aria-label="Sprawdź odczyt">
  <header><h3>Sprawdź przed zapisem</h3><span>{szkic.numer?"Sezon "+szkic.numer:""}</span></header>
  <div className="liga-pola">
   <label>Data screenów<input type="date" value={szkic.dzien} max={dzis} disabled={zapis} onChange={e=>{if(e.target.value&&e.target.value<=dzis)onDate(e.target.value);}}/></label>
   {szkic.brakNumeru&&<label>Numer sezonu<input inputMode="numeric" defaultValue={szkic.numer||""} disabled={zapis} onBlur={e=>onNumer(Number(e.target.value.replace(/\D/g,""))||null)}/></label>}
  </div>
  {szkic.bledy.map((b,i)=><p key={i} role="alert" className="liga-blad">{b}</p>)}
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
  {zwiady.map((z,i)=><ZwiadSzkic key={z.nazwa+"|"+z.nazwaRywala} z={z} s={s} rywale={rywale} dzis={dzis} zapis={zapis} onChange={v=>zwiad(i,v)} onRemove={()=>zwiad(i,null)}/>)}
  {blokady.length>0&&<ul className="liga-blokady" aria-label="Do uzupełnienia">{blokady.slice(0,6).map((b,i)=><li key={i}>{b}</li>)}</ul>}
  {uwagi.length>0&&<ul className="liga-uwagi" aria-label="Sprawdź ze screenem">{uwagi.slice(0,6).map((b,i)=><li key={i}>{b}</li>)}</ul>}
  <div className="liga-akcje"><button type="button" className="liga-glowny" disabled={zapis||puste||blokady.length>0} onClick={onSave}>{zapis?"Zapisuję…":uwagi.length?"Sprawdzone, zapisz":"Zapisz"}</button><button type="button" disabled={zapis} onClick={onCancel}>Odrzuć</button></div>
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
function PodsumowanieSezonu({dane,walki,dzis}){
 const klucze=sezonyLigi(dane),[wybor,setWybor]=useState(null),klucz=klucze.includes(wybor)?wybor:dane.aktywny;
 const p=useMemo(()=>podsumowanieSezonu(dane,klucz,walki,warsawDay,dzis),[dane,klucz,walki,dzis]);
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
  {p.niepelny&&<p className="liga-przypis">Ostatni ranking jest z {dataPl(p.dzien)}, a sezon skończył się {dataPl(s.koniec)}. Wgraj końcowy RANKING, jeśli go masz.</p>}
  {p.rundy!==null&&p.znane<p.rundy&&<p className="liga-przypis">{p.znane?"Znane wyniki walk: "+p.znane+" z "+p.rundy+". Tylko z nich wybieram najlepszą i najgorszą.":"Nie znam wyników pojedynczych walk tego sezonu."} Liczba dzielnic zakłada {DZIELNICE} na walkę.</p>}
  {klucz!==dane.aktywny&&<><button type="button" className="liga-zwin" aria-expanded={tabela} onClick={()=>setTabela(v=>!v)}>{tabela?"Zwiń tabelę":"Pokaż tabelę sezonu "+p.numer}</button>
   {tabela&&<ol className="liga-wiersze liga-archiwum">{tabelaDnia(s,p.dzien).map(g=><li key={g.id} className={g.nasz?"liga-nasz":undefined}><div className="liga-odczyt"><b>#{g.poz}</b><span>{g.nazwa}</span><em>{g.kor}</em><em>{g.pkt}</em></div></li>)}</ol>}</>}
  <div className="liga-kopiuj"><button type="button" onClick={kopiuj}>Kopiuj na czat</button><span role="status">{kopia}</span></div>
 </section>;
}
function StareRankingi({walki}){
 const stare=(walki||[]).flatMap(w=>w.ligSnapshots||[]).sort((a,b)=>new Date(b.data)-new Date(a.data));
 return stare.length?<details className="liga-ramka"><summary>Starsze rankingi ({stare.length})</summary>{stare.map(x=><div key={x.id}><h4>{x.nazwa}, {new Date(x.data).toLocaleDateString("pl-PL")}</h4><ol className="liga-wiersze">{(x.gangi||[]).map((g,i)=><li key={i}><div className="liga-odczyt"><b>#{g.pozycja}</b><span>{g.nazwa}</span><em>{g.wygrane}</em><em>{g.punkty}</em></div></li>)}</ol></div>)}</details>:null;
}
export default function LigaView({stan,walki,isAdmin,onSave,odczytaj=odczytajScreenyLigi,clock=Date.now}){
 const {dane,gotowe,blad}=stan,teraz=clock(),dzis=warsawDay(teraz);
 const obraz=useMemo(()=>obrazLigi(dane,walki,clock()),[dane,walki,clock]);
 const [postep,setPostep]=useState(""),[szkic,setSzkic]=useState(null),[ekrany,setEkrany]=useState([]),[komunikat,setKomunikat]=useState(null),[zapis,setZapis]=useState(false),[dzien,setDzien]=useState(null);
 const plik=useRef(null),token=useRef({}),zywe=useRef(true);
 useEffect(()=>{zywe.current=true;return()=>{zywe.current=false;};},[]);
 useLayoutEffect(()=>{const t=token.current;setBattleDraft(t,!!szkic);return()=>setBattleDraft(t,false);},[szkic]);
 const przelicz=(lista,data,bledy=[],numer)=>{
  const wejscie=numer?lista.map(e=>({...e,sezon:numer})):lista,ts=clock();
  const koniec=data===warsawDay(ts)?koniecZOdliczania(wejscie.map(e=>e.koniec).find(Boolean),ts,warsawDay):null;
  const d=przygotujImport(dane,wejscie,data,koniec);
  setSzkic({...d,bledy:[...bledy,...d.bledy],brakNumeru:lista.some(e=>e.typ!=="obrazenia")&&!lista.some(e=>e.sezon)});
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
  <div className="liga-gora"><div><h2>Liga</h2><small>{s?"Sezon "+s.numer+(s.dywizja?", dywizja "+s.dywizja:"")+(s.koniec&&s.koniec>=dzis?", koniec "+dataPl(s.koniec):""):gotowe?"Brak danych":"Wczytuję…"}</small></div>
   {isAdmin&&!szkic&&<><input ref={plik} type="file" accept="image/*" multiple className="liga-ukryte" aria-label="Screeny ligi" tabIndex={-1} onChange={wgraj}/><button type="button" className="liga-glowny" disabled={!gotowe||!!postep} onClick={()=>plik.current?.click()}>{postep||"Wgraj screeny"}</button></>}</div>
  {blad&&<p role="alert" className="liga-blad">{blad}</p>}
  {komunikat&&<p role={komunikat.zle?"alert":"status"} className={komunikat.zle?"liga-blad":"liga-ok"}>{komunikat.tekst}</p>}
  {szkic&&<PodgladImportu szkic={szkic} setSzkic={setSzkic} liga={dane} dzis={dzis} zapis={zapis} onDate={d=>przelicz(ekrany,d,[],szkic.brakNumeru?szkic.numer:null)} onNumer={n=>przelicz(ekrany,szkic.dzien,[],n)} onSave={zapisz} onCancel={()=>{setSzkic(null);setEkrany([]);}}/>}
  {!obraz&&gotowe&&!szkic&&<section className="liga-ramka liga-pusto"><h3>Nie ma jeszcze tabeli</h3><p>{isAdmin?"Wgraj z gry screeny RANKING (cała tabela, zwykle dwa) i BITWY na kolejne dni. Możesz zaznaczyć wszystkie naraz.":"Zastępca lub admin musi wgrać screeny ligi."}</p></section>}
  {obraz?.mecz&&<section className="liga-ramka" aria-label="Następna walka"><header><h3>Następna walka</h3></header><KartaRywala obraz={obraz} tekst={false}/></section>}
  {s&&<SekcjaZwiad s={s} sezon={dane.aktywny} rev={dane.rev} mecz={obraz.mecz} isAdmin={isAdmin&&!szkic} onSave={onSave}/>}
  {obraz&&<Gangus porady={obraz.porady}/>}
  {obraz&&<section className="liga-ramka" aria-label="Tabela ligi"><header><h3>Tabela</h3>{dni.length>1?<label><span className="liga-ukryte">Dzień tabeli</span><select value={wybrany} onChange={e=>setDzien(e.target.value)}>{dni.map(d=><option key={d} value={d}>{etykietaDnia(d,dzis)}</option>)}</select></label>:<span>{etykietaDnia(wybrany,dzis)}</span>}</header>
   <table className="liga-tabela"><thead><tr><th scope="col">#</th><th scope="col">Gang</th><th scope="col">Korony</th><th scope="col">Punkty</th></tr></thead>
    <tbody>{tabela.map(g=><tr key={g.id} className={g.nasz?"liga-nasz":g.id===obraz.mecz?.rywal?"liga-cel":undefined}><td>{g.poz}</td><th scope="row">{g.nazwa}{s.gangi[g.id].dawne.length>0&&<small>dawniej {s.gangi[g.id].dawne.at(-1)}</small>}</th><td>{g.kor}</td><td>{g.pkt}</td></tr>)}</tbody></table>
   {obraz.x.wyzej&&<p className="liga-stopka">Do #{obraz.x.wyzej.poz}: {obraz.x.strata?korony(obraz.x.strata):"tyle samo koron"}{obraz.x.nizej?". Nad #"+obraz.x.nizej.poz+": "+(obraz.x.przewaga?korony(obraz.x.przewaga):"tyle samo koron"):""}.</p>}
  </section>}
  {s&&Object.keys(s.mecze).length>0&&<section className="liga-ramka" aria-label="Terminarz"><header><h3>Terminarz</h3></header><ul className="liga-terminarz">{Object.keys(s.mecze).sort().map(d=>{const m=s.mecze[d],w=m.wynik;return <li key={d} className={d===obraz.mecz?.dzien?"liga-cel":undefined}><span>{etykietaDnia(d,dzis)}{m.godz&&!w?", "+m.godz:""}</span><b>{s.gangi[m.rywal].nazwa}</b>{w?<strong className={w[0]>w[1]?"liga-w":w[0]<w[1]?"liga-p":undefined}>{w.join(":")}</strong>:<span>{obraz.x.tabela.find(g=>g.id===m.rywal)?"#"+obraz.x.tabela.find(g=>g.id===m.rywal).poz:""}</span>}</li>;})}</ul></section>}
  {s&&<PodsumowanieSezonu dane={dane} walki={walki} dzis={dzis}/>}
  {s&&isAdmin&&!szkic&&<NazwyRywali s={s} sezon={dane.aktywny} rev={dane.rev} walki={walki} onSave={onSave}/>}
  <StareRankingi walki={walki}/>
 </div>;
}
