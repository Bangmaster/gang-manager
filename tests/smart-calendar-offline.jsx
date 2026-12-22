import React,{useMemo,useRef,useState} from "react";
import ReactDOM from "react-dom/client";
import {CalendarView} from "../src/CalendarView";
import {calendarPublication,mutateCalendarState,readCalendarMeta} from "../src/calendarEvents.mjs";

// The published calendar component and reducers are unchanged; all demo data
// below stay in memory and reset on reload. No application or backend imports.
const day="2026-12-18",morning={kind:"diamentowe",day,cycleDay:"2026-12-17",planId:"demo"};
function createDemo(){
 const events=Object.fromEntries(["2026-07-24","2026-11-20","2026-11-27","2026-12-04","2026-12-11",day].map((d,i)=>[d,[{id:"heist-"+i,typ:"card_heist",tekst:"Card Heist"}]]));
 return {events:calendarPublication(events,morning),meta:readCalendarMeta()};
}
function Demo(){
 const [role,setRole]=useState("admin"),[failure,setFailure]=useState(false),[active,setActive]=useState("demo"),[tab,setTab]=useState("calendar"),[revision,setRevision]=useState(0);
 const saved=useRef(createDemo()),listener=useRef(null);
 const subscribe=useMemo(()=>callback=>{listener.current=callback;callback(saved.current.events,true,saved.current.meta);return ()=>{listener.current=null;};},[]);
 const notify=()=>listener.current?.(saved.current.events,true,saved.current.meta);
 const save=async request=>{if(failure)throw Error("Symulowany błąd zapisu");saved.current=mutateCalendarState(saved.current.events,saved.current.meta,request,role);notify();return true;};
 const publish=evening=>{const planId=evening?"evening":"morning-retry";saved.current={...saved.current,events:calendarPublication(saved.current.events,{...morning,...(evening?{cycleDay:day}:{}),planId},saved.current.meta)};setActive(planId);notify();};
 const reset=()=>{saved.current=createDemo();setRole("admin");setFailure(false);setActive("demo");setTab("calendar");setRevision(v=>v+1);notify();};
 return <main className="demo-shell">
  <header className="demo-header"><strong>SMART CALENDAR · TESTER OFFLINE</strong><small>Dane demonstracyjne · 18.12.2026 · bez Firebase</small></header>
  <section className="demo-controls" aria-label="Sterowanie testerem">
   <label>Rola demo<select value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
   <div className="demo-buttons"><button onClick={()=>publish(false)}>Ponów poranną publikację</button><button onClick={()=>publish(true)}>Symuluj wieczorną publikację</button><button aria-pressed={failure} onClick={()=>setFailure(x=>!x)}>{failure?"Wyłącz błąd zapisu":"Symuluj błąd zapisu"}</button><button onClick={reset}>Reset testera</button></div>
  </section>
  {role==="czlonek"?<p>Brak dostępu do kalendarza dowództwa.</p>:tab==="calendar"?<CalendarView key={revision} role={role} subscribe={subscribe} onSave={save} activePlan={{idRozpiski:active}} onOpenTrade={()=>setTab("trade")} todayOverride={day}/>:<section className="demo-controls"><p>Rozpiska demo · bez połączenia z produkcją.</p><button onClick={()=>setTab("calendar")}>Wróć do kalendarza</button></section>}
  <footer className="demo-footer">Kandydat: {__SMART_CALENDAR_CANDIDATE_SHA__.slice(0,12)} · tester: {__SMART_CALENDAR_TESTER_SHA__.slice(0,12)}<br/>Odświeżenie resetuje dane testowe.</footer>
 </main>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<Demo/>);
