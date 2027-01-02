import {StrategyPriority,CommandSeasonControl} from "./SeasonStrategy";
import {buildStrategyContext} from "./strategyContext.mjs";
import React,{useMemo,useState} from "react";
import {buildCommandCenter,commandLeader,commandRoute} from "./commandCenter.mjs";
import CommandCardHead,{CommandIcon} from "./CommandCardHead";
import {FamilyCrown} from "./FamilyHeader";
import "./commandCenter.css";
import "./leadership.css";
import BossAssistant from "./BossAssistant";
import {buildBossAssistant} from "./bossAssistant.mjs";
import {CalendarEventForm} from "./CalendarView";
import DailyEventReminder from "./DailyEventReminder";
import {KartaRywala,obrazLigi,useLiga} from "./LigaView";

const quick=[["trade","aktywna","Rozpiska"],["addWar","walki","Walki"],["calendar","calendar","Kalendarz"],["intel","command","Intelligence"]];
const more=[["generate","Przygotuj rozpiskę V4"],["gangs","Gangi"],["members","Członkowie"],["announcement","Przygotuj ogłoszenie"],["calendar","Zaplanuj wydarzenie"]];
// Polish plural for the 0–10 battles actually shown.
const warTitle=n=>n===1?"Ostatnia walka":n>=5?"Ostatnie "+n+" walk":n>1?"Ostatnie "+n+" walki":"Ostatnie walki";
function AlertRow({alert:a,navigate}){
 return <button type="button" className={"cc-alert cc-"+a.level} aria-label={(a.level==="urgent"?"Pilne":a.level==="warning"?"Uwaga":"Informacja")+": "+a.title+" · "+a.detail} onClick={()=>navigate(a.route)}>
  <span className="cc-indicator" aria-hidden="true">{a.level==="urgent"?"!":a.level==="warning"?"◇":"✓"}</span>
  <span><b>{a.title}</b><span>{a.detail}</span></span><span aria-hidden="true">›</span>
 </button>;
}
// Opponent shortcut: hidden until the league knows the next battle.
function CommandLiga({subscribe,walki,archiwum,onOpen,clock}){
 const {dane}=useLiga(subscribe),obraz=useMemo(()=>obrazLigi(dane,walki,clock(),archiwum),[dane,walki,archiwum,clock]);
 if(!obraz?.mecz)return null;
 return <section className="cc-block" aria-label="Następna walka"><CommandCardHead icon="walki" title="Następna walka"/><div className="liga liga-command"><KartaRywala obraz={obraz}/></div><button type="button" className="cc-disclosure" onClick={onOpen}>Otwórz Ligę<span aria-hidden="true">›</span></button></section>;
}
function Center({warStatistics,onRefreshStats,user,data,history,statusOnline,gangReady,rosterReady=gangReady,historyReady,onNavigate,onOpenProfile,onSaveCalendar,subscribeCalendar,subscribeLiga,onSaveStrategy,children,clock}){
 const [calendarOpen,setCalendarOpen]=useState(false),[actionsOpen,setActionsOpen]=useState(false),[alertsOpen,setAlertsOpen]=useState(false);
 const [details,setDetails]=useState(false),[bossOpen,setBossOpen]=useState(false),[search,setSearch]=useState(""),[refresh,setRefresh]=useState(0);
 const ready=gangReady===true&&rosterReady===true;
 const report=useMemo(()=>buildCommandCenter({data,history,statusOnline,gangReady:ready,historyReady,now:clock(),refresh,statistics:warStatistics}),[data,history,statusOnline,ready,historyReady,clock,refresh,warStatistics]);
 const strategy=useMemo(()=>buildStrategyContext({strategyState:data?.warStrategyV1,walki:data?.walki,roster:data?.czlonkowie,ready,now:Math.max(warStatistics?.now??0,clock()),refresh}),[data?.warStrategyV1,data?.walki,data?.czlonkowie,ready,warStatistics,clock,refresh]);
 const boss=useMemo(()=>bossOpen?buildBossAssistant({walki:data?.walki,roster:data?.czlonkowie,ready,now:clock(),refresh,statistics:warStatistics}):null,[bossOpen,data?.walki,data?.czlonkowie,ready,clock,refresh,warStatistics]);
 const navigate=key=>{const route=commandRoute(user,key);if(route){if(key==="war")onNavigate?.(route[0],route[1],report.wars?.latest?.id);else onNavigate?.(...route);}};
 const roster=ready&&Array.isArray(data?.czlonkowie)?data.czlonkowie:[];
 const matches=search.trim()?roster.filter(m=>typeof m?.nazwa==="string"&&m.nazwa.toLowerCase().includes(search.trim().toLowerCase())).slice(0,8):[];
 const priority=report.alerts.filter(a=>a.level!=="info").slice(0,3);
 const visible=alertsOpen?report.alerts:priority;
 const t=report.trade,tradeValue=!t?"—":t.state==="none"?"Brak aktywnej":t.state==="unknown"?"Do weryfikacji":t.confirmed+"/"+t.total;
 const tradeNote=!t?"Synchronizacja":t.state==="none"?"Brak rozpiski w toku":t.state==="unknown"?"Niepełne potwierdzenia":"Potwierdzenia nadawców";
 const wars=report.wars,collection=data?.leadershipCollectionReady===false?null:report.collection;
 return <section className="cc-shell" aria-label="FAMILY COMMAND CENTER">
  <header className="cc-hero"><span aria-hidden="true"><FamilyCrown size={26}/></span><h2>FAMILY <strong>COMMAND</strong></h2><button type="button" aria-label="Przelicz lokalnie" onClick={()=>{setRefresh(x=>x+1);onRefreshStats?.();}}>↻</button></header>

  <CommandSeasonControl state={data?.warStrategyV1} ready={ready} canEdit={user?.rola==="admin"} onSave={onSaveStrategy}/>

  {subscribeCalendar&&onSaveCalendar&&<DailyEventReminder subscribe={subscribeCalendar} onSave={onSaveCalendar} clock={clock}/>}

  {subscribeLiga&&<CommandLiga subscribe={subscribeLiga} walki={data?.walki} archiwum={data?.archiwumWalk} onOpen={()=>navigate("league")} clock={clock}/>}

  <section className="cc-block" aria-label="Centrum operacyjne">
   <CommandCardHead icon="alert" title="Wymaga uwagi"><span className={"cc-attention"+(report.attention?" cc-attention-active":"")}>{report.attention}</span></CommandCardHead>
   {!priority.length&&<p className="cc-muted">Brak wykrytych spraw do kontroli.</p>}
   <div className="cc-alerts">{visible.map(a=><AlertRow key={a.id} alert={a} navigate={navigate}/>)}</div>
   {report.alerts.length>priority.length&&<button type="button" className="cc-disclosure" aria-expanded={alertsOpen} onClick={()=>setAlertsOpen(v=>!v)}>{alertsOpen?"Zwiń alerty":"Pokaż wszystkie alerty ("+report.alerts.length+")"}<span aria-hidden="true">{alertsOpen?"−":"+"}</span></button>}
  </section>

  <div className="cc-kpis" role="group" aria-label="Kondycja FAMILY">
   <section className="cc-block cc-kpi" aria-label="Rozpiska">
    <CommandCardHead icon="aktywna" title="Rozpiska"/>
    <strong>{tradeValue}</strong><span>{tradeNote}</span>
   </section>
   <section className="cc-block cc-kpi" aria-label="Ostatnie walki">
    <CommandCardHead icon="walki" title={warTitle(wars?.valid?wars.results.length:0)}><b>{wars?.valid&&wars.results.length?wars.wins+" W · "+wars.losses+" P":"—"}{wars?.valid&&wars.undetermined>0?" · "+wars.undetermined+" ?":""}</b></CommandCardHead>
    {wars?.valid&&wars.results.length>0&&<div className="cc-results" role="list" aria-label="Wyniki ostatnich walk, od najnowszej">{wars.results.map((r,i)=><span key={i} role="listitem" aria-label={r==="W"?"Wygrana":r==="P"?"Porażka":"Brak wyniku"} className={r==="W"?"cc-result-win":r==="P"?"cc-result-loss":"cc-result-unknown"}>{r}</span>)}</div>}
    <span>{!wars?.valid?"Dane do weryfikacji":!wars.results.length?"Brak zapisanych walk":"W — wygrane · P — porażki"+(wars.undetermined?" · ? — brak wyniku":"")}</span>
   </section>
  </div>

  <StrategyPriority compact context={strategy} onOpenProfile={onOpenProfile}/>

  <section className="cc-block" aria-label="Akcje dowódcy">
   <CommandCardHead icon="dane" title="Szybki dostęp"/>
   <div className="cc-quick">{quick.map(([id,icon,label])=><button key={id} type="button" onClick={()=>navigate(id)}><span aria-hidden="true"><CommandIcon id={icon}/></span>{label}</button>)}</div>
   <button type="button" className="cc-disclosure" aria-expanded={actionsOpen} onClick={()=>setActionsOpen(v=>!v)}>{actionsOpen?"Zwiń pozostałe akcje":"Pozostałe akcje"}<span aria-hidden="true">{actionsOpen?"−":"+"}</span></button>
   {actionsOpen&&<div className="cc-actions">{more.map(([id,label])=><button key={label} type="button" onClick={()=>id==="calendar"&&onSaveCalendar?setCalendarOpen(v=>!v):navigate(id)} aria-expanded={id==="calendar"&&onSaveCalendar?calendarOpen:undefined}>{label}<span aria-hidden="true">›</span></button>)}</div>}
   {calendarOpen&&onSaveCalendar&&<div className="cc-calendar" hidden={!actionsOpen}><CalendarEventForm onSave={onSaveCalendar}/><button type="button" onClick={()=>setCalendarOpen(false)}>Zamknij formularz</button></div>}
   {actionsOpen&&<div>
    <label className="cc-search">Znajdź kartotekę gracza<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Wpisz nick" disabled={!ready}/></label>
    {matches.map((m,i)=><button className="cc-profile" key={i} type="button" onClick={()=>onOpenProfile?.(m.nazwa)}>Kartoteka {m.nazwa} ›</button>)}
   </div>}
  </section>

  <section className="cc-block cc-stats" aria-label="Statystyki">
  <CommandCardHead icon="raport" title="Statystyki"/>
  <button type="button" className="cc-disclosure cc-legacy" aria-expanded={bossOpen} onClick={()=>setBossOpen(x=>!x)}>Rozwój LVL i wyróżnienia <span aria-hidden="true">{bossOpen?"−":"+"}</span></button>
  {bossOpen&&<div className="cc-secondary"><p className="cc-muted">Statystyki informacyjne, niezależnie od aktualnego priorytetu.</p><BossAssistant report={boss} onOpenProfile={onOpenProfile}/></div>}

  <button type="button" className="cc-disclosure cc-legacy" aria-expanded={details} onClick={()=>setDetails(x=>!x)}>Statystyki szczegółowe <span aria-hidden="true">{details?"−":"+"}</span></button>
  {details&&<div className="cc-legacy-stats"><div className="cc-collection"><div><small>Kolekcja główna</small><b>{collection?collection.pct.toFixed(1)+"%":"—"}</b></div>{collection&&<progress max={100} value={collection.pct} aria-label="Postęp kolekcji"/>}</div>{children??<p className="cc-muted">Szczegóły dostępne w Dashboardzie.</p>}</div>}
  </section>
  <footer>Potwierdzenie nie dowodzi dostawy. Dane mogą synchronizować się niezależnie.</footer>
 </section>;
}
export default function CommandCenter(props){return commandLeader(props.user)?<Center {...props} clock={props.clock||Date.now}/>:null;}
