import React,{useEffect,useReducer,useRef,useState} from "react";
import {REMINDER_TYPES,eventType,reminderNeeded,warsawDay} from "./calendarEvents.mjs";
import {EventIcon} from "./CalendarView";
import CommandCardHead from "./CommandCardHead";
const KEY="family-event-reminder-dismissed";
const readDismissed=()=>{try{return window.localStorage.getItem(KEY);}catch{return null;}};

// Small COMMAND prompt: record today's Card Heist / House of Risk with one tap.
// Shown only on server-confirmed calendar data, never as a guess.
export default function DailyEventReminder({subscribe,onSave,clock=Date.now}){
 const [calendar,setCalendar]=useState(null),[dismissed,setDismissed]=useState(readDismissed);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[saved,setSaved]=useState(null);
 const [,refresh]=useReducer(x=>x+1,0),lock=useRef(false),request=useRef(null);
 useEffect(()=>subscribe((events,fresh)=>setCalendar(fresh===true?events:null),()=>setCalendar(null)),[subscribe]);
 // An app left open overnight must ask about the new day.
 useEffect(()=>{document.addEventListener("visibilitychange",refresh);return ()=>document.removeEventListener("visibilitychange",refresh);},[]);
 const day=warsawDay(clock());
 if(saved?.day===day&&(!calendar||!reminderNeeded(calendar,day)))return <p className="cc-reminder-done" role="status">✓ Dodano do kalendarza: {eventType(saved.typ).label}</p>;
 if(!calendar||dismissed===day||!reminderNeeded(calendar,day))return null;
 const add=async typ=>{
  if(lock.current)return;
  if(warsawDay(clock())!==day){refresh();return;}
  lock.current=true;setBusy(true);setError("");
  try{
   // The same id on retry prevents a duplicate after a lost connection.
   if(request.current?.typ!==typ||request.current.day!==day)request.current={action:"add",id:window.crypto.randomUUID(),day,typ,title:"",note:""};
   if(await onSave(request.current)!==true)throw Error("Nie potwierdzono zapisu.");
   request.current=null;setSaved({day,typ});
  }catch(e){setError(e.message||"Nie udało się zapisać wydarzenia.");}
  finally{lock.current=false;setBusy(false);}
 };
 const dismiss=()=>{try{window.localStorage.setItem(KEY,day);}catch{}setDismissed(day);};
 return <section className="cc-block cc-reminder" aria-label="Przypomnienie o wydarzeniu">
  <CommandCardHead icon="calendar" title="A może dziś startuje Card Heist albo House of Risk?"><button type="button" className="cc-reminder-skip" disabled={busy} onClick={dismiss}>Dziś nie</button></CommandCardHead>
  <div className="cc-quick">{REMINDER_TYPES.map(typ=><button key={typ} type="button" disabled={busy} onClick={()=>add(typ)}><span aria-hidden="true"><EventIcon typ={typ}/></span>DZIŚ {eventType(typ).label}</button>)}</div>
  {error&&<p role="alert" className="cc-reminder-error">{error}</p>}
 </section>;
}
