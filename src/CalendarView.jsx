import React,{useEffect,useMemo,useRef,useState} from "react";
import {EVENT_TYPES,selectableTypes,legendTypes,eventType,eventName,eventGroups,calendarStats,upcomingCalendar,dayKey,warsawDay,publicationNeedsReview,readCalendarMeta} from "./calendarEvents.mjs";
import "./calendarEvents.css";
const months=["Styczeń","Luty","Marzec","Kwiecień","Maj","Czerwiec","Lipiec","Sierpień","Wrzesień","Październik","Listopad","Grudzień"];
const displayDay=d=>d.split("-").reverse().join(".");
export function EventIcon({typ}){
 const t=eventType(typ);
 if(!t.chip)return t.icon;
 return <svg className="fc-chip" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <circle cx="12" cy="12" r="11" fill="#c8252c"/>
  <circle cx="12" cy="12" r="9.25" fill="none" stroke="#fff" strokeWidth="3.5" strokeDasharray="4.844 4.844"/>
  <circle cx="12" cy="12" r="6.5" fill="#c8252c" stroke="#fff" strokeWidth="1"/>
  <path d="M12 8.2 15 12l-3 3.8L9 12z" fill="#fff"/>
 </svg>;
}
const newId=()=>window.crypto.randomUUID();
const displayNote=e=>e.notatka??(e.typ!=="inne"&&e.tekst!==eventName(e)?e.tekst:"");

// Shared form. The controller supplies a transaction-backed save function.
export function CalendarEventForm({onSave,initialDay,editing,onDone}){
 const original=editing?.entry,auto=original?.source==="publication";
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
  <label>Rodzaj wydarzenia<select value={typ} disabled={busy||auto} onChange={e=>setTyp(e.target.value)}>{selectableTypes(original?.typ).map(([id,t])=><option key={id} value={id}>{t.icon} {t.label}</option>)}</select></label>
  {typ==="inne"&&<label>Nazwa wydarzenia<input value={title} maxLength={120} required disabled={busy} onChange={e=>setTitle(e.target.value)}/></label>}
  <label>Data rozpoczęcia<input type="date" min="1900-01-01" max={auto?(original.publicationDay??editing.day):"9999-12-31"} required value={day} disabled={busy} onChange={e=>setDay(e.target.value)}/></label>
  {auto&&<p>Publikacja: {displayDay(original.publicationDay??editing.day)}. Zmieniasz wyłącznie wpis w kalendarzu, nie rozpiskę.</p>}
  <label>Informacja dodatkowa (opcjonalna)<textarea rows={2} maxLength={400} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
  <button type="submit" className="fc-primary" disabled={busy||!onSave}>{busy?"Zapisywanie…":original?"Zapisz zmiany":"+ Dodaj do kalendarza"}</button>
  {message&&<p role={error?"alert":"status"} className={error?"fc-error":"fc-success"}>{message}</p>}
 </form>;
}
function CalendarTrustSettings({trustedFrom,onSave,today}){
 const [date,setDate]=useState(trustedFrom??""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const lock=useRef(false);
 const save=async e=>{
  e.preventDefault();if(!onSave||lock.current)return;
  lock.current=true;setBusy(true);setMessage("");
  try{if(await onSave({action:"trustedFrom",trustedFrom:date||null,expected:trustedFrom})!==true)throw Error("Nie potwierdzono zapisu.");setMessage("✓ Zapisano ustawienia.");}
  catch(e){setMessage(e.message||"Nie udało się zapisać ustawień.");}
  finally{lock.current=false;setBusy(false);}
 };
 return <form className="fc-form fc-trust" aria-label="Ustawienia analizy" onSubmit={save}>
  <label>Wiarygodna historia od<input type="date" min="1900-01-01" max={today} value={date} disabled={busy||!onSave} onChange={e=>setDate(e.target.value)}/></label>
  <p>Starsze wpisy pozostają w kalendarzu. Pusta data wyłącza prognozy.</p>
  <button type="submit" className="fc-primary" disabled={busy||!onSave||(date||null)===trustedFrom}>{busy?"Zapisywanie…":"Zapisz ustawienia"}</button>
  {message&&<p role={message.startsWith("✓")?"status":"alert"}>{message}</p>}
 </form>;
}
const confidenceLabels={low:"Niska",medium:"Umiarkowana",high:"Wysoka"};
export function CalendarView({subscribe,onSave,role,activePlan,onOpenTrade,todayOverride}){
 const today=todayOverride||warsawDay();
 const [selected,setSelected]=useState(today),[month,setMonth]=useState(today.slice(0,7));
 const [events,setEvents]=useState({}),[meta,setMeta]=useState(readCalendarMeta),[ready,setReady]=useState(false),[loadError,setLoadError]=useState("");
 const [group,setGroup]=useState("card_heist"),[editing,setEditing]=useState(null),[adding,setAdding]=useState(false),[settings,setSettings]=useState(false);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const deleteLock=useRef(false);
 useEffect(()=>subscribe((data,fresh,metadata)=>{setEvents(data);setMeta(metadata??readCalendarMeta());setReady(fresh===true);setLoadError("");},err=>{setReady(false);setLoadError(err.message||"Nie udało się odczytać kalendarza.");}),[subscribe]);
 const [year,m]=month.split("-").map(Number),monthIndex=m-1;
 const first=new Date(Date.UTC(year,monthIndex,1)).getUTCDay(),offset=(first+6)%7,total=new Date(Date.UTC(year,monthIndex+1,0)).getUTCDate();
 const shiftMonth=delta=>{
  const d=new Date(Date.UTC(year,monthIndex+delta,1)),next=dayKey(d.getUTCFullYear(),d.getUTCMonth(),1);
  if(next.slice(0,4)<"1900"||next.slice(0,4)>"9999")return;
  setMonth(next.slice(0,7));setSelected(next.slice(0,7)===today.slice(0,7)?today:next);setEditing(null);setAdding(false);setMessage("");
 };
 const pick=day=>{setSelected(day);setMonth(day.slice(0,7));setAdding(false);setEditing(null);setMessage("");};
 const groups=useMemo(()=>eventGroups(events),[events]),chosen=groups.some(g=>g.key===group)?group:(groups[0]?.key??group);
 const stats=useMemo(()=>calendarStats(events,chosen,today,meta.trustedFrom),[events,chosen,today,meta.trustedFrom]);
 const soon=useMemo(()=>upcomingCalendar(events,today),[events,today]);
 const remove=async entry=>{
  if(deleteLock.current||!ready||(entry.source==="publication"&&role!=="admin")||!window.confirm(entry.source==="publication"?"Usunąć wydarzenie z kalendarza? Rozpiska pozostanie bez zmian.":"Usunąć to wydarzenie z kalendarza?"))return;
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
       <span>{i+1}</span><span className="fc-markers">{types.map(t=><span key={t} title={eventType(t).label}><EventIcon typ={t}/></span>)}</span>
     </button>;
    })}
   </div>
   <div className="fc-legend">{legendTypes(events,month).map(([id,t])=><span key={id}><b style={{color:t.color}}><EventIcon typ={id}/></b> {t.label}</span>)}</div>
   <button type="button" className="fc-link" onClick={()=>pick(today)}>Wróć do dzisiaj</button>
  </section>
  <section className="fc-panel" aria-label="Wybrany dzień">
   <div className="fc-day-heading"><h3>{displayDay(selected)} {selected===today?"• DZISIAJ":""}</h3>{save&&<button type="button" onClick={()=>{setAdding(v=>!v);setEditing(null);}}>＋ Dodaj</button>}</div>
   {ready&&!(events[selected]?.length)&&<p>Brak zarejestrowanych wydarzeń.</p>}
   {(events[selected]??[]).map(e=><article className="fc-event" key={e.id} style={{borderLeftColor:eventType(e.typ).color}}>
    <span className="fc-event-icon" aria-hidden="true"><EventIcon typ={e.typ}/></span>
    <div><strong>{eventName(e)}</strong>{displayNote(e)&&<p>{displayNote(e)}</p>}
    <small>{e.source==="publication"?"Automatycznie z rozpiski":"Wpis ręczny"}</small>
    {e.source==="publication"&&e.publicationDay&&<small>Publikacja: {displayDay(e.publicationDay)}{e.corrected?" • data skorygowana":""}</small>}
    {publicationNeedsReview(e,selected)&&<p className="fc-warning">Sprawdź start: wymiana zaczyna się o 21:00. Sugerowana data: {displayDay(e.cycleDay)}.</p>}
    {e.source==="publication"&&e.planId===activePlan?.idRozpiski&&onOpenTrade&&<button className="fc-link" type="button" onClick={onOpenTrade}>Przejdź do rozpiski ›</button>}</div>
    {(e.source!=="publication"||role==="admin")&&save&&<div className="fc-event-actions"><button type="button" disabled={busy} aria-label={"Edytuj "+eventName(e)} onClick={()=>{setEditing({day:selected,entry:e});setAdding(false);}}>✎</button><button type="button" disabled={busy} aria-label={"Usuń "+eventName(e)} onClick={()=>remove(e)}>×</button></div>}
   </article>)}
   {message&&<p role={message.startsWith("✓")?"status":"alert"}>{message}</p>}
   {(adding||(editing&&(editing.entry.source!=="publication"||role==="admin")))&&<CalendarEventForm key={editing?selected+editing.entry.id:selected} initialDay={selected} editing={editing} onSave={save} onDone={day=>{pick(day);setMessage("✓ Zapisano wydarzenie.");}}/>}
  </section>
  <section className="fc-panel" aria-label="Analiza wydarzeń">
   <div className="fc-day-heading"><h3>ANALIZA WYDARZEŃ</h3>{role==="admin"&&<button type="button" aria-expanded={settings} onClick={()=>setSettings(v=>!v)}>⚙ Ustawienia</button>}</div>
   {settings&&role==="admin"&&ready&&<CalendarTrustSettings key={meta.trustedFrom??"none"} trustedFrom={meta.trustedFrom} onSave={save} today={today}/>}
   {!ready?<p>Statystyki oczekują na aktualne dane.</p>:<>
   <p>{meta.trustedFrom?"Wiarygodna historia od: "+displayDay(meta.trustedFrom):"Nie ustawiono początku wiarygodnej historii."}</p>
   {groups.length?<><label>Rodzaj wydarzenia<select value={chosen} onChange={e=>setGroup(e.target.value)}>{groups.map(g=><option key={g.key} value={g.key}>{g.icon} {g.label}</option>)}</select></label>
   {stats.last?<><div className="fc-stats"><div><small>Ostatni zapisany start</small><strong>{displayDay(stats.last)}</strong></div><div><small>Dni od startu</small><strong>{stats.since}</strong></div><div><small>Typowy odstęp (mediana)</small><strong>{stats.median===null?"—":stats.median.toLocaleString("pl",{maximumFractionDigits:1})+" dni"}</strong></div><div><small>Wiarygodne wystąpienia</small><strong>{stats.trustedDays.length}</strong></div></div>
   <small className="fc-history-label">Historia zapisanych wydarzeń</small>
   <div className="fc-history">{stats.days.slice(-5).map((d,i,all)=><React.Fragment key={d}>{i>0&&<small>› {stats.intervals[stats.intervals.length-all.length+i]} dni ›</small>}<span>{displayDay(d)}</span></React.Fragment>)}</div>
   <div className="fc-estimate"><small>Szacowany kolejny start – niepotwierdzony</small><strong>{stats.forecast?(stats.forecast.to<today?"Okno prognozy minęło":displayDay(stats.forecast.from)+" – "+displayDay(stats.forecast.to)):"Brak wiarygodnej prognozy"}</strong>
   {stats.forecast?<><p>Wiarygodność: <b className={"fc-confidence fc-"+stats.forecast.confidence}>{confidenceLabels[stats.forecast.confidence]}</b></p><p>{stats.forecast.to<today?"Ostatnie okno: "+displayDay(stats.forecast.from)+" – "+displayDay(stats.forecast.to)+". ":""}{stats.forecast.irregular?"Odstępy są nieregularne. ":""}Mediana i zakres z {stats.gaps.length} odstępów. To nie jest oficjalny harmonogram.</p></>:<p>{!meta.trustedFrom?"Ustaw początek wiarygodnej historii.":stats.pending?"Sprawdź daty porannych publikacji.":"Potrzeba co najmniej 5 wiarygodnych wystąpień."}</p>}</div></>:<p>Brak wystąpień do dzisiaj.</p>}</>:<p>Dodaj wydarzenia, aby zbierać historię.</p>}</>}
  </section>
  <section className="fc-panel"><h3>NADCHODZĄCE • 30 DNI</h3>{ready&&soon.length===0&&<p>Brak zapisanych wydarzeń.</p>}
   {soon.map(([day,entries])=><button className="fc-upcoming" type="button" key={day} onClick={()=>pick(day)}><strong>{displayDay(day)}</strong><span>{entries.map(e=><span key={e.id}><EventIcon typ={e.typ}/> {eventName(e)}</span>)}</span><span aria-hidden="true">›</span></button>)}
  </section>
 </section>;
}
