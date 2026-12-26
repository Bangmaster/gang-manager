import React,{useMemo,useState} from "react";
import {buildCommandCenter,commandLeader,commandRoute} from "./commandCenter.mjs";
import "./commandCenter.css";
import "./leadership.css";
import BossAssistant from "./BossAssistant";
import {buildBossAssistant} from "./bossAssistant.mjs";
import {CalendarEventForm} from "./CalendarView";
const quick=[["trade","⇄","Rozpiska"],["addWar","⚔","Walki"],["intel","♛","Intelligence"],["gangs","▥","Gangi"],["members","♟","Członkowie"],["calendar","▦","Kalendarz"]];
const actions=[["generate","Przygotuj rozpiskę V4"],["addWar","Dodaj walkę"],["announcement","Przygotuj ogłoszenie"],["members","Zarządzaj członkami"],["calendar","Zaplanuj wydarzenie"]];
function Center({user,data,history,statusOnline,gangReady,rosterReady=gangReady,historyReady,onNavigate,onOpenProfile,onSaveCalendar,children,clock}){
 const [calendarOpen,setCalendarOpen]=useState(false);
 const [details,setDetails]=useState(false),[search,setSearch]=useState(""),[refresh,setRefresh]=useState(0);
 const report=useMemo(()=>buildCommandCenter({data,history,statusOnline,gangReady,historyReady,now:clock(),refresh}),[data,history,statusOnline,gangReady,historyReady,clock,refresh]);
 const boss=useMemo(()=>buildBossAssistant({walki:data?.walki,roster:data?.czlonkowie,ready:gangReady===true&&rosterReady===true,now:clock(),refresh}),[data?.walki,data?.czlonkowie,gangReady,rosterReady,clock,refresh]);
 const navigate=key=>{const route=commandRoute(user,key);if(route){if(key==="war")onNavigate?.(route[0],route[1],report.wars?.latest?.id);else onNavigate?.(...route);}};
 const roster=Array.isArray(data?.czlonkowie)?data.czlonkowie:[];
 const matches=search.trim()?roster.filter(m=>typeof m?.nazwa==="string"&&m.nazwa.toLowerCase().includes(search.trim().toLowerCase())).slice(0,8):[];
 const t=report.trade,tiles=[["Członkowie",report.roster??"—","Aktualny skład"],["Online w aplikacji",report.online??"—","Widoczne sygnały < 90 s"],["Rozpiska",t?.state==="none"?"—":t?.state==="unknown"?"?":t?t.confirmed+"/"+t.total:"—",t?.state==="none"?"Brak aktywnej":t?.state==="unknown"?"Dane do kontroli":"Potwierdzenia sesji"],["Do sprawdzenia",report.attention,"Alerty operacyjne"]];
 return <section className="cc-shell" aria-label="FAMILY COMMAND CENTER">
 <header className="cc-hero"><span aria-hidden="true">♛</span><h2>FAMILY</h2><strong>COMMAND CENTER</strong><small>LOYALTY · POWER · RESPECT</small></header>
 <div className="cc-welcome"><div><h3>Witaj, {user.login||"Dowódco"}</h3><small>BRIEFING 2.0 · ODPRAWA DOWÓDZTWA</small></div><button type="button" onClick={()=>setRefresh(x=>x+1)}>Przelicz lokalnie</button></div>
 <div className="cc-tiles">{tiles.map(([label,val,note])=><div key={label} className="cc-tile"><small>{label}</small><strong>{val}</strong><span>{note}</span></div>)}</div>
 <h3>CENTRUM OPERACYJNE</h3><div className="cc-alerts">{[["urgent","WYMAGA REAKCJI"],["warning","DO OBSERWACJI"],["info","DOBRE WIADOMOŚCI"]].filter(([level])=>report.alerts.some(a=>a.level===level)).map(([level,label])=><React.Fragment key={level}><h4 className="fl-briefing-label">{label}</h4>{report.alerts.filter(a=>a.level===level).map(a=><button key={a.id} type="button" className={"cc-alert cc-"+a.level} onClick={()=>navigate(a.route)}><span className="cc-indicator" aria-hidden="true">{a.level==="urgent"?"!":a.level==="warning"?"◇":"✓"}</span><span><small>{a.level==="urgent"?"PILNE":a.level==="warning"?"UWAGA":"INFORMACJA"}</small><b>{a.title}</b><span>{a.detail}</span></span><span aria-hidden="true">›</span></button>)}</React.Fragment>)}</div>
 {!report.alerts.length&&<p>Brak wykrytych alertów. To nie jest gwarancja braku problemów.</p>}
 <BossAssistant report={boss} onOpenProfile={onOpenProfile}/>
 <h3>SZYBKI DOSTĘP</h3><div className="cc-quick">{quick.map(([id,icon,label])=><button key={id} type="button" onClick={()=>navigate(id)}><span aria-hidden="true">{icon}</span>{label}</button>)}</div>
 <h3>KONDYCJA FAMILY</h3><div className="cc-condition"><div>Postęp kolekcji głównej <b>{report.collection?report.collection.pct.toFixed(1)+"%":"—"}</b></div>{report.collection&&<progress max={100} value={report.collection.pct} aria-label="Postęp kolekcji"/>}<div>Ostatnie maks. 10 walk <b>{report.wars?.valid?report.wars.wins+" W · "+report.wars.losses+" P · "+report.wars.undetermined+" ?":"—"}</b></div><div className="cc-results">{report.wars?.results.map((r,i)=><span key={i} className={"cc-result-"+(r==="W"?"win":r==="P"?"loss":"unknown")}>{r}</span>)}</div><small>W — wygrana · P — porażka · ? — nieustalony wynik. Kolekcja: bieżący krąg.</small></div>
 <h3>AKCJE DOWÓDCY</h3><div className="cc-actions">{actions.map(([id,label])=><button key={label} type="button" onClick={()=>id==="calendar"&&onSaveCalendar?setCalendarOpen(v=>!v):navigate(id)}>{label}<span aria-hidden="true">›</span></button>)}</div>
 {calendarOpen&&onSaveCalendar&&<CalendarEventForm onSave={onSaveCalendar}/>}
 <label className="cc-search">Znajdź kartotekę gracza<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Wpisz nick" /></label>
 {matches.map((m,i)=><button className="cc-profile" key={i} type="button" onClick={()=>onOpenProfile?.(m.nazwa)}>Kartoteka {m.nazwa} ›</button>)}
 <button type="button" className="cc-legacy" aria-expanded={details} onClick={()=>setDetails(x=>!x)}>Statystyki szczegółowe {details?"−":"+"}</button>
 {details&&<div className="cc-legacy-stats">{children}</div>}
 <footer>LEADERS ONLY · Potwierdzenia nie dowodzą dostawy. Dane mogą synchronizować się niezależnie.</footer>
 </section>;
}
export default function CommandCenter(props){return commandLeader(props.user)?<Center {...props} clock={props.clock||Date.now}/>:null;}
