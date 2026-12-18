import React,{useEffect,useMemo,useRef,useState} from "react";
import {EVENT_TYPES,eventType,eventName,eventGroups,calendarStats,upcomingCalendar,dayKey,warsawDay} from "./calendarEvents.mjs";
import "./calendarEvents.css";
const months=["Styczeń","Luty","Marzec","Kwiecień","Maj","Czerwiec","Lipiec","Sierpień","Wrzesień","Październik","Listopad","Grudzień"];
const displayDay=d=>d.split("-").reverse().join(".");
const newId=()=>window.crypto.randomUUID();
const displayNote=e=>e.notatka??(e.typ!=="inne"&&e.tekst!==eventName(e)?e.tekst:"");

// Shared form. The controller supplies a transaction-backed save function.
export function CalendarEventForm({onSave,initialDay,editing,onDone}){
 const original=editing?.entry;
 const [day,setDay]=useState(initialDay||warsawDay()),[typ,setTyp]=useState(original?(Object.hasOwn(EVENT_TYPES,original.typ)?original.typ:"inne"):"card_heist");
 const [title,setTitle]=useState(original&&(original.typ==="inne"||!Object.hasOwn(EVENT_TYPES,original.typ))?original.tekst:""),[note,setNote]=useState(original?displayNote(original):"");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState(false);
 const lock=useRef(false),idRef=useRef(null);
 const submit=async e=>{
  e.preventDefault();if(lock.current||!onSave)return;
  lock.current=true;setBusy(true);setMessage("");setError(false);
  try{
   if(!idRef.current)idRef.current=original?.id??newId();
   const request={action:original?"edit":"add",id:idRef.current,day,typ,title,note,...(original?{fromDay:editing.day,expected:original}:{})};
   if(await onSave(request)!==true)throw Error("Nie potwierdzono zapisu.");
   setMessage("✓ Zapisano wydarzenie.");setError(false);
   if(!original){idRef.current=null;setTitle("");setNote("");}
   onDone?.(day);
  }catch(e){setError(true);setMessage(e.message||"Nie udało się zapisać wydarzenia.");}
  finally{lock.current=false;setBusy(false);}
 };
 return <form className="fc-form" aria-label={original?"Edytuj wydarzenie":"Dodaj wydarzenie"} onSubmit={submit}>
  <h3>{original?"Edytuj wydarzenie":"Dodaj wydarzenie"}</h3>
  <label>Rodzaj wydarzenia<select value={typ} disabled={busy} onChange={e=>setTyp(e.target.value)}>{Object.entries(EVENT_TYPES).map(([id,t])=><option key={id} value={id}>{t.icon} {t.label}</option>)}</select></label>
  {typ==="inne"&&<label>Nazwa wydarzenia<input value={title} maxLength={120} required disabled={busy} onChange={e=>setTitle(e.target.value)}/></label>}
  <label>Data rozpoczęcia<input type="date" min="1900-01-01" max="9999-12-31" required value={day} disabled={busy} onChange={e=>setDay(e.target.value)}/></label>
  <label>Informacja dodatkowa (opcjonalna)<textarea rows={2} maxLength={400} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
  <button type="submit" className="fc-primary" disabled={busy||!onSave}>{busy?"Zapisywanie…":original?"Zapisz zmiany":"+ Dodaj do kalendarza"}</button>
  {message&&<p role={error?"alert":"status"} className={error?"fc-error":"fc-success"}>{message}</p>}
 </form>;
}
export function CalendarView({subscribe,onSave,activePlan,onOpenTrade,todayOverride}){
 const today=todayOverride||warsawDay();
 const [selected,setSelected]=useState(today),[month,setMonth]=useState(today.slice(0,7));
 const [events,setEvents]=useState({}),[ready,setReady]=useState(false),[loadError,setLoadError]=useState("");
 const [group,setGroup]=useState("card_heist"),[editing,setEditing]=useState(null),[adding,setAdding]=useState(false);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const deleteLock=useRef(false);
 useEffect(()=>subscribe((data,fresh)=>{setEvents(data);setReady(fresh===true);setLoadError("");},err=>{setReady(false);setLoadError(err.message||"Nie udało się odczytać kalendarza.");}),[subscribe]);
 const [year,m]=month.split("-").map(Number),monthIndex=m-1;
 const first=new Date(Date.UTC(year,monthIndex,1)).getUTCDay(),offset=(first+6)%7,total=new Date(Date.UTC(year,monthIndex+1,0)).getUTCDate();
 const shiftMonth=delta=>{
  const d=new Date(Date.UTC(year,monthIndex+delta,1)),next=dayKey(d.getUTCFullYear(),d.getUTCMonth(),1);
  if(next.slice(0,4)<"1900"||next.slice(0,4)>"9999")return;
  setMonth(next.slice(0,7));setSelected(next.slice(0,7)===today.slice(0,7)?today:next);setEditing(null);setAdding(false);setMessage("");
 };
 const pick=day=>{setSelected(day);setMonth(day.slice(0,7));setAdding(false);setEditing(null);setMessage("");};
 const groups=useMemo(()=>eventGroups(events),[events]),chosen=groups.some(g=>g.key===group)?group:(groups[0]?.key??group);
 const stats=useMemo(()=>calendarStats(events,chosen,today),[events,chosen,today]);
 const soon=useMemo(()=>upcomingCalendar(events,today),[events,today]);
 const remove=async entry=>{
  if(deleteLock.current||!ready||!window.confirm("Usunąć to wydarzenie z kalendarza?"))return;
  deleteLock.current=true;setBusy(true);setMessage("");
  try{if(await onSave({action:"delete",id:entry.id,day:selected,fromDay:selected,expected:entry})!==true)throw Error("Nie potwierdzono usunięcia.");
   setMessage("✓ Usunięto wydarzenie.");setEditing(null);
  }catch(e){setMessage(e.message||"Błąd usuwania.");}
  finally{deleteLock.current=false;setBusy(false);}
 };
 const save=ready?onSave:null;
 return <section className="fc-shell" aria-label="FAMILY CALENDAR">
  <header className="fc-header"><span aria-hidden="true">📅</span><div><h2>FAMILY CALENDAR</h2><p>EVENT CENTER</p></div></header>
  {loadError?<p role="alert" className="fc-error">{loadError} Zapis zablokowany.</p>:!ready?<p role="status">Oczekiwanie na potwierdzone dane kalendarza…</p>:null}
  <section className="fc-panel">
   <nav className="fc-nav" aria-label="Miesiąc"><button type="button" aria-label="Poprzedni miesiąc" onClick={()=>shiftMonth(-1)}>‹</button><h3>{months[monthIndex]} {year}</h3><button type="button" aria-label="Następny miesiąc" onClick={()=>shiftMonth(1)}>›</button></nav>
   <div className="fc-grid">
    {["PN","WT","ŚR","CZ","PT","SB","ND"].map(d=><span className="fc-weekday" key={d}>{d}</span>)}
    {Array.from({length:offset},(_,i)=><span key={"empty"+i}/>)}
    {Array.from({length:total},(_,i)=>{
     const day=dayKey(year,monthIndex,i+1),rows=events[day]??[],types=[...new Set(rows.map(e=>e.typ))];
     return <button type="button" className={"fc-day"+(day===selected?" fc-selected":"")+(day===today?" fc-today":"")+(rows.length?" fc-event-day":"")} key={day} aria-pressed={day===selected} aria-label={displayDay(day)+(rows.length?": "+rows.map(eventName).join(", "):": brak wydarzeń")} onClick={()=>pick(day)}>
       <span>{i+1}</span><span className="fc-markers">{types.map(t=><span key={t} title={eventType(t).label}>{eventType(t).icon}</span>)}</span>
     </button>;
    })}
   </div>
   <div className="fc-legend">{Object.entries(EVENT_TYPES).filter(([id])=>["złote","diamentowe","card_heist","inne"].includes(id)||Object.values(events).some(rows=>rows.some(e=>e.typ===id))).map(([id,t])=><span key={id}><b style={{color:t.color}}>{t.icon}</b> {t.label}</span>)}</div>
   <button type="button" className="fc-link" onClick={()=>pick(today)}>Wróć do dzisiaj</button>
  </section>
  <section className="fc-panel" aria-label="Wybrany dzień">
   <div className="fc-day-heading"><h3>{displayDay(selected)} {selected===today?"• DZISIAJ":""}</h3>{save&&<button type="button" onClick={()=>{setAdding(v=>!v);setEditing(null);}}>＋ Dodaj</button>}</div>
   {ready&&!(events[selected]?.length)&&<p>Brak zarejestrowanych wydarzeń.</p>}
   {(events[selected]??[]).map(e=><article className="fc-event" key={e.id} style={{borderLeftColor:eventType(e.typ).color}}>
    <span className="fc-event-icon" aria-hidden="true">{eventType(e.typ).icon}</span>
    <div><strong>{eventName(e)}</strong>{displayNote(e)&&<p>{displayNote(e)}</p>}
    <small>{e.source==="publication"?"Automatycznie z rozpiski":"Wpis ręczny"}</small>
    {e.source==="publication"&&e.planId===activePlan?.idRozpiski&&onOpenTrade&&<button className="fc-link" type="button" onClick={onOpenTrade}>Przejdź do rozpiski ›</button>}</div>
    {e.source!=="publication"&&save&&<div className="fc-event-actions"><button type="button" disabled={busy} aria-label={"Edytuj "+eventName(e)} onClick={()=>{setEditing({day:selected,entry:e});setAdding(false);}}>✎</button><button type="button" disabled={busy} aria-label={"Usuń "+eventName(e)} onClick={()=>remove(e)}>×</button></div>}
   </article>)}
   {message&&<p role={message.startsWith("✓")?"status":"alert"}>{message}</p>}
   {(adding||editing)&&<CalendarEventForm key={editing?selected+editing.entry.id:selected} initialDay={selected} editing={editing} onSave={save} onDone={day=>{pick(day);setMessage("✓ Zapisano wydarzenie.");}}/>}
  </section>
  <section className="fc-panel" aria-label="Analiza wydarzeń">
   <h3>ANALIZA WYDARZEŃ</h3>
   {!ready?<p>Statystyki oczekują na aktualne dane.</p>:groups.length?<><label>Rodzaj wydarzenia<select value={chosen} onChange={e=>setGroup(e.target.value)}>{groups.map(g=><option key={g.key} value={g.key}>{g.icon} {g.label}</option>)}</select></label>
   {stats.last?<><div className="fc-stats"><div><small>Ostatni start</small><strong>{displayDay(stats.last)}</strong></div><div><small>Dni od startu</small><strong>{stats.since}</strong></div><div><small>Średni odstęp</small><strong>{stats.mean===null?"—":stats.mean.toLocaleString("pl",{maximumFractionDigits:1})+" dni"}</strong></div><div><small>Min. / maks.</small><strong>{stats.min===null?"—":stats.min+" / "+stats.max+" dni"}</strong></div></div>
   <div className="fc-history">{stats.days.slice(-5).map((d,i,all)=><React.Fragment key={d}>{i>0&&<small>› {stats.intervals[stats.intervals.length-all.length+i]} dni ›</small>}<span>{displayDay(d)}</span></React.Fragment>)}</div>
   <div className="fc-estimate"><small>Szacowany kolejny start – niepotwierdzony</small><strong>{stats.estimate?displayDay(stats.estimate):"Za mało danych"}</strong><p>{stats.estimate?(stats.estimate<today?"Szacowana data już minęła. ":"")+"Prosta średnia z "+stats.intervals.length+" odstępów. To nie jest oficjalny harmonogram.":"Potrzeba co najmniej 3 zapisanych wystąpień."}</p></div></>:<p>Brak wystąpień do dzisiaj.</p>}</>:<p>Dodaj wydarzenia, aby zbierać historię.</p>}
  </section>
  <section className="fc-panel"><h3>NADCHODZĄCE • 30 DNI</h3>{ready&&soon.length===0&&<p>Brak zapisanych wydarzeń.</p>}
   {soon.map(([day,entries])=><button className="fc-upcoming" type="button" key={day} onClick={()=>pick(day)}><strong>{displayDay(day)}</strong><span>{entries.map(e=><span key={e.id}>{eventType(e.typ).icon} {eventName(e)}</span>)}</span><span aria-hidden="true">›</span></button>)}
  </section>
 </section>;
}
