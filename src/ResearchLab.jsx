import React,{useEffect,useRef,useState} from "react";
import {STUDIES,MODES,SYMBOLS,HITS,SERIES,SHIELDS,YESNO,RESEARCH_KEY,MAX_ROWS,MAX_SESSIONS,canResearch,allowedMultipliers,optionalNumber,readResearch,writeResearch,researchTransition,summarizeResearch,rowCount} from "./familyV6.mjs";
import {ModeFields,NumericField} from "./FamilyIntelligence";
import "./familyV6.css";

const studyNames={SPIN:"Symbole",DAMAGE:"Obrażenia",AMMO:"Amunicja",EVENT:"Punkty eventu",EQUIPMENT:"Wyposażenie",XP:"Forsa / XP",SERIES:"Seria",DEFENCE:"Obrona"};
const defaultContext={mode:"walki",multiplier:100,study:"SPIN",gameVersion:"",eventName:"",level:"",equipment:"",series:"unknown",target:""};
const defaultRow={symbols:["unknown","unknown","unknown"],hit:"unknown",damage:"",points:"",gross:"",refund:"",won:"",before:"",after:"",cash:"",otherAmmo:"",shield:"unknown",counter:"unknown",series:"unknown"};
const fmt=v=>v===null||v===undefined?"—":v.toLocaleString("pl-PL");
const date=t=>new Date(t).toLocaleString("pl-PL");
const getStorage=()=>window.localStorage;
const fields=[["damage","Faktyczne obrażenia"],["points","Punkty eventu"],["gross","Koszt ammo brutto"],["refund","Zwrot ekwipunku"],["won","Wygrane ammo"],["before","Saldo przed"],["after","Saldo po"],["cash","Forsa"],["otherAmmo","Inne zmiany ammo"]];
function Select({label,options,value,onChange,disabled=false}){
 return <label className="f6-field">{label}<select value={value} onChange={e=>onChange(e.target.value)} disabled={disabled}>{Object.entries(options).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>;
}
function ContextText({label,value,onChange,max=100}){
 return <label className="f6-field">{label}<input type="text" maxLength={max} value={value} onChange={e=>onChange(e.target.value)} placeholder="Nieznane / opcjonalnie"/></label>;
}
function Summary({session}){
 const s=summarizeResearch(session);
 const show=v=>v.count?fmt(v.value)+" ("+v.count+"/"+s.total+" wpisów)":"Nieznane";
 return <section className="f6-card" aria-label="Obserwacje próby"><h3>Obserwacje próby</h3><div className="f6-grid">
  <div className="f6-mini"><small>Zapisane losowania</small><b data-testid="research-count">{s.total}</b></div><div className="f6-mini"><small>Pełne symbole</small><b>{s.complete}/{s.total}</b></div>
  <div className="f6-mini"><small>Krytyki / znany typ</small><b>{s.known?s.critical+"/"+s.known:"—"}</b></div><div className="f6-mini"><small>Superkrytyki / krytyki</small><b>{s.critical?s.supercritical+"/"+s.critical:"—"}</b></div>
 </div><details><summary>Pokrycie i koszt</summary><div className="f6-line"><span>Znane typy trafień</span><b>{s.known}/{s.total}</b></div><div className="f6-line"><span>Sprzeczny typ i symbole</span><b>{s.conflicts}</b></div><div className="f6-line"><span>Superataki / zwykłe ataki</span><b>{s.normal?s.superattack+"/"+s.normal:"—"}</b></div><div className="f6-line"><span>Zaobserwowany koszt brutto</span><b>{show(s.gross)}</b></div><div className="f6-line"><span>Koszt przy założeniu mnożnika</span><b>{fmt(s.assumedGross)}</b></div><div className="f6-line"><span>Zwrot ekwipunku</span><b>{show(s.refund)}</b></div><div className="f6-line"><span>Wygrane ammo</span><b>{show(s.won)}</b></div></details><p className="f6-note">Tylko zarejestrowane obserwacje, bez prognozy szans. Niepełne wpisy liczą się do liczby losowań, a sprzeczne typy nie wchodzą do mianownika znanych trafień.</p></section>;
}
function HistoryRows({session}){
 const [page,setPage]=useState(0),size=20;
 const last=Math.max(0,Math.ceil(session.rows.length/size)-1),index=Math.min(page,last);
 const rows=session.rows.slice().reverse().slice(index*size,(index+1)*size);
 return <div className="f6-card"><h3>Wpisy próby {session.id}</h3>
 <details><summary>Warunki historyczne</summary><div className="f6-line"><span>Wersja gry / event</span><b>{session.context.gameVersion||"Nieznana"} / {session.context.eventName||"Nieznany"}</b></div><div className="f6-line"><span>Poziom / wyposażenie</span><b>{fmt(session.context.level)} / {session.context.equipment||"Nieznane"}</b></div><div className="f6-line"><span>Seria / cel</span><b>{SERIES[session.context.series]} / {session.context.target||"Nieznany"}</b></div></details>
 {rows.map((r,i)=><details key={session.rows.length-index*size-i}><summary>#{session.rows.length-index*size-i} · {r.symbols.map(s=>SYMBOLS[s]).join(" · ")} · {HITS[r.hit]}</summary><small>{date(r.at)}</small>{fields.map(([k,l])=><div key={k} className="f6-line"><span>{l}</span><b>{fmt(r[k])}</b></div>)}<div className="f6-line"><span>Kamizelka / kontratak / seria</span><b>{SHIELDS[r.shield]} / {YESNO[r.counter]} / {SERIES[r.series]}</b></div></details>)}
 <div className="f6-actions"><button type="button" disabled={index===0} onClick={()=>setPage(index-1)}>Nowsze</button><button type="button" disabled={index===last} onClick={()=>setPage(index+1)}>Starsze</button></div><small>Strona {index+1}/{last+1} · {session.rows.length} zapisanych losowań.</small>
 </div>;
}
function ResearchContent({user}){
 const [snapshot,setSnapshot]=useState(null),[notice,setNotice]=useState(""),[blocked,setBlocked]=useState(true);
 const [context,setContext]=useState(defaultContext),[row,setRow]=useState(defaultRow),[selected,setSelected]=useState(null);
 const snapRef=useRef(null),blockedRef=useRef(true);
 function applySnapshot(s){snapRef.current=s;setSnapshot(s);blockedRef.current=false;setBlocked(false);}
 function fail(e){blockedRef.current=true;setBlocked(true);setNotice(e?.message||"Nie udało się potwierdzić lokalnego zapisu.");}
 function reload(){
  try{applySnapshot(readResearch(getStorage(),user));setNotice("Wczytano lokalne badania.");}
  catch(e){fail(e);}
 }
 useEffect(()=>{
  reload();
  const changed=e=>{if(e.key===RESEARCH_KEY||e.key===null){blockedRef.current=true;setBlocked(true);setNotice("Lokalny zapis zmienił się w innej karcie. Wczytaj dane ponownie.");}};
  window.addEventListener("storage",changed);return()=>window.removeEventListener("storage",changed);
  // Only mounted for strict admin; new login remounts this view.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 const state=snapshot?.state,a=state?.active;
 function act(action,success){
  if(blockedRef.current||!snapRef.current||!canResearch(user)){setNotice("Zapis jest niedostępny. Wczytaj dane ponownie.");return false;}
  let next;
  try{next=researchTransition(snapRef.current.state,action,user);}
  catch(e){setNotice(e.message);return false;}
  try{applySnapshot(writeResearch(getStorage(),snapRef.current.raw,next,user));setNotice(success+" · zapis lokalny potwierdzony.");return true;}
  catch(e){fail(e);return false;}
 }
 const setC=(k,v)=>setContext(c=>({...c,[k]:v}));
 const setR=(k,v)=>setRow(r=>({...r,[k]:v}));
 const changeMode=m=>setContext(c=>({...c,mode:m,multiplier:allowedMultipliers(m).includes(c.multiplier)?c.multiplier:100}));
 function start(){
  const level=optionalNumber(context.level,{min:1});
  if(context.level!==""&&level===null){setNotice("Popraw poziom gracza.");return;}
  if(act({type:"start",context:{...context,level}},"Rozpoczęto próbę")){setRow(defaultRow);setSelected(null);}
 }
 function add(){
  const values={};
  for(const [k,l] of fields){
   const v=optionalNumber(row[k],{min:k==="otherAmmo"?-1e9:0});
   if(row[k]!==""&&v===null){setNotice("Popraw pole: "+l+".");return;}
   values[k]=v;
  }
  if(act({type:"add",row:{...row,...values}},"Dodano jedno losowanie"))setRow(defaultRow);
 }
 const history=state?.history??[];
 const chosen=history.find(s=>s.id===selected);
 return <section className="f6 f6-research" aria-label="RESEARCH LAB"><div className="f6-hero f6-hero-small"><small>RESEARCH LAB · ADMIN</small><h2>Laboratorium badań</h2><p>Zapisuj każde losowanie, również bez trafienia.</p></div>
 <p className="f6-note">Badania są wyłącznie na tym urządzeniu, bez synchronizacji. Nie wpisuj nicków, danych prywatnych ani sekretów. Wyczyszczenie danych przeglądarki może usunąć historię. Widoczność tylko dla admina nie zabezpiecza przed osobą mającą dostęp do urządzenia.</p>
 <div className="f6-status" role="status">{notice}</div>
 {blocked&&<div className="f6-card"><b>Zapis niedostępny lub zmieniony</b><p className="f6-note">Nie nadpisujemy poprzednich badań. Szkic formularza pozostaje na ekranie.</p><button type="button" className="f6-primary" onClick={reload}>Wczytaj dane ponownie</button></div>}
 {state&&<>
 <div className="f6-card"><div className="f6-line"><h3>Sesja badawcza</h3><span>{a?(a.paused?"Wstrzymana":"Aktywna"):"Brak sesji"}</span></div>
 {a?<><p><b>Próba {a.id} · {MODES[a.context.mode]} ×{a.context.multiplier}</b></p><p className="f6-note">{studyNames[a.context.study]} · {a.context.gameVersion||"Wersja nieznana"}</p><details><summary>Warunki próby (zablokowane)</summary><div className="f6-line"><span>Event</span><b>{a.context.eventName||"Nieznany"}</b></div><div className="f6-line"><span>Poziom</span><b>{fmt(a.context.level)}</b></div><div className="f6-line"><span>Wyposażenie</span><b>{a.context.equipment||"Nieznane"}</b></div><div className="f6-line"><span>Seria</span><b>{SERIES[a.context.series]}</b></div><div className="f6-line"><span>Cel</span><b>{a.context.target||"Nieznany"}</b></div></details>
 <div className="f6-actions"><button type="button" disabled={blocked} onClick={()=>act({type:a.paused?"resume":"pause"},a.paused?"Wznowiono próbę":"Wstrzymano próbę")}>{a.paused?"Wznów":"Wstrzymaj"}</button><button type="button" disabled={blocked} onClick={()=>act({type:"finish"},"Zakończono próbę")}>Zakończ próbę</button></div></>:<>
 <ModeFields mode={context.mode} multiplier={context.multiplier} onMode={changeMode} onMultiplier={v=>setC("multiplier",v)}/><Select label="Badanie" options={Object.fromEntries(STUDIES.map(k=>[k,studyNames[k]]))} value={context.study} onChange={v=>setC("study",v)}/>
 <details><summary>Warunki i wyposażenie</summary><ContextText label="Wersja gry" value={context.gameVersion} onChange={v=>setC("gameVersion",v)}/><ContextText label="Event" value={context.eventName} onChange={v=>setC("eventName",v)}/><NumericField label="Poziom gracza" value={context.level} onChange={v=>setC("level",v)} min={1}/><ContextText label="Zestaw wyposażenia / bonusy" max={200} value={context.equipment} onChange={v=>setC("equipment",v)}/><Select label="Seria początkowa" options={SERIES} value={context.series} onChange={v=>setC("series",v)}/><ContextText label="Warunki celu" value={context.target} onChange={v=>setC("target",v)}/></details><button type="button" className="f6-primary" disabled={blocked||state.nextId>MAX_SESSIONS||rowCount(state)>=MAX_ROWS} onClick={start}>Rozpocznij próbę</button>
 </>}
 <small>Zmiana trybu, mnożnika lub warunków wymaga nowej próby. Limit lokalny: {rowCount(state)}/{MAX_ROWS} losowań, {state.nextId-1}/{MAX_SESSIONS} prób.</small></div>
 {a&&!a.paused&&<div className="f6-card"><h3>Nowe losowanie</h3><div className="f6-symbols">{row.symbols.map((v,i)=><Select key={i} label={"Symbol "+(i+1)} options={SYMBOLS} value={v} onChange={x=>setR("symbols",row.symbols.map((y,j)=>j===i?x:y))}/>)}</div><Select label="Typ trafienia" options={HITS} value={row.hit} onChange={v=>setR("hit",v)}/>
 <div className="f6-grid">{fields.slice(0,5).map(([k,l])=><NumericField key={k} label={l} value={row[k]} onChange={v=>setR(k,v)}/>)}</div>
 <details><summary>Więcej efektów i saldo</summary><div className="f6-grid">{fields.slice(5).map(([k,l])=><NumericField key={k} label={l} value={row[k]} onChange={v=>setR(k,v)} signed={k==="otherAmmo"}/>)}</div><Select label="Kamizelka" options={SHIELDS} value={row.shield} onChange={v=>setR("shield",v)}/><Select label="Kontratak" options={YESNO} value={row.counter} onChange={v=>setR("counter",v)}/><Select label="Stan serii przy losowaniu" options={SERIES} value={row.series} onChange={v=>setR("series",v)}/></details>
 <div className="f6-actions"><button type="button" className="f6-primary" disabled={blocked||rowCount(state)>=MAX_ROWS} onClick={add}>Zapisz losowanie</button><button type="button" disabled={blocked||!a.rows.length} onClick={()=>act({type:"undo"},"Cofnięto ostatni wpis")}>Cofnij ostatnie</button></div><small>Puste pole liczby oznacza nieznaną wartość; wpisz 0, jeśli jest potwierdzone.</small>{a.rows.length>0&&<p className="f6-note">Ostatni zapis: {a.rows.at(-1).symbols.map(s=>SYMBOLS[s]).join(" · ")} · {HITS[a.rows.at(-1).hit]}</p>}</div>}
 {a&&<Summary session={a}/>}
 <div className="f6-card"><h3>Historia prób</h3>{!history.length?<p className="f6-note">Brak zakończonych prób.</p>:<div className="f6-history">{history.slice().reverse().map(s=><button type="button" key={s.id} aria-expanded={selected===s.id} onClick={()=>setSelected(v=>v===s.id?null:s.id)}><span>Próba {s.id} · {MODES[s.context.mode]} ×{s.context.multiplier}<small>{studyNames[s.context.study]} · {date(s.started)}</small></span><b>{s.rows.length} wpisów ›</b></button>)}</div>}</div>{chosen&&<><Summary session={chosen}/><HistoryRows key={chosen.id} session={chosen}/></>}
 </>}
 <div className="f6-card"><h3>Kalibracja</h3><p className="f6-note">Próby → analiza → zatwierdzone parametry. Prognozowanie i publikacja współczynników nie są częścią tej wersji.</p></div>
 </section>;
}
export function ResearchLab({user}){
 return canResearch(user)?<ResearchContent key={String(user?.login??"admin")} user={user}/>:null;
}
