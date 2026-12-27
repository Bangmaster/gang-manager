import React,{useState,useMemo,useRef} from "react";
import {createRoot} from "react-dom/client";
import CommandCenter from "../src/CommandCenter";
import IntelligenceView from "../src/IntelligenceView";
import {levelStatsNote,levelProvisional,levelOmissionNote} from "../src/levelProgress.mjs";
import {loadWarBackup,applyStrategy,buildComparison,simulateSettings,MAX_BACKUP_BYTES} from "./command-real-data-core.mjs";
const now=Date.parse("2026-12-26T14:00:00Z");
const names=["ALFA","BRAVO","CHARLIE","DELTA","ECHO","FOXTROT","BardzoDługiNickBezSpacjiDoTestuDowodzenia"];
const roster=names.map((nazwa,i)=>({id:String(i),nazwa,krag:1}));
function demoData(mode){
 const row=(i,n)=>({nazwa:names[i],poziom:100+n*[5,20,0,10,3,1,12][i],poziomNiepewny:mode==="legacy"&&i===1?undefined:false,obrazenia:[2000,2000,0,1000,500,300,200][i],tarcze:0,bylNaWalce:true});
 const dates=["2026-12-20T22:59:00Z","2026-12-20T23:00:00Z","2026-12-23T12:00:00Z","2026-12-26T12:00:00Z"];
 const walki=mode==="empty"?[]:dates.map((data,n)=>({id:"w"+n,data,nazwa:"Walka "+n,wazna:n===3,...(n===0?{wygrana:false}:n===3?{}:{wygrana:true}),gracze:roster.map((_,i)=>row(i,n))}));
 return {data:{czlonkowie:roster,walki,talie:[{id:"d",nazwa:"Talia demo",karty:[{nazwa:"X"},{nazwa:"Y"}]}],posiadane:{"0_d_X":true},aktywnaWymiana:{idRozpiski:"demo",data:new Date(now-1000).toISOString(),wymiany:[{od:"ALFA"},{od:"BRAVO"}],potwierdzone:{ALFA:true}},warStrategyV1:null},now,history:[],historyReady:true,real:false};
}
const date=t=>new Date(t).toLocaleString("pl-PL",{timeZone:"Europe/Warsaw",dateStyle:"short",timeStyle:"short"});
const num=v=>v==null?"—":v.toLocaleString("pl-PL");
const lvl=(v,p=false)=>v==null?"—":(v>0?"+":"")+num(v)+" LVL"+(p?"*":"");
const status={ID:"HOLD · niejednoznaczna tożsamość",HOLD:"HOLD · dane do weryfikacji",DIFF:"NIEZGODNOŚĆ · nie wydawać",MISSING:"Brak porównywalnego LVL",MATCH:"Zgodne dostępne wartości",PROVISIONAL:"Zgodne wartości wstępne — wymagają sprawdzenia"};
function Metrics({rows}){return <div className="demo-metrics">{rows.map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}</div>}
function Evidence({model,selected,setSelected,roster}){
 const row=selected?model.forPlayer(selected):null,p=row?.level,mode=model.priority.selection.mode;
 const provisional=levelProvisional(p);
 return <section className="demo-evidence" aria-label="Porównanie statystyk">
  <strong>STATISTICS GUARD · ten sam backup i okres</strong>
  <label>Gracz<select aria-label="Gracz" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Wybierz gracza</option>{[...new Set(roster.map(m=>m.nazwa))].map(n=><option key={n}>{n}</option>)}</select></label>
  {row&&<><p role="status" data-testid="parity">{status[row.status]}</p>
   {p&&<>
    <strong>Sezon · przyrost LVL</strong>
    <Metrics rows={[["WALKI",lvl(row.wLvl,provisional)],["COMMAND · BOSS",lvl(row.cLvl,provisional)],["Kartoteka",lvl(row.pLvl,provisional)],["RAPORT",lvl(row.rLvl,provisional)]]}/>
    <small>{levelStatsNote(p)}{row.issue?" · "+row.issue:""}</small>
    <strong>Sezon · zapisane DMG</strong>
    <Metrics rows={[["WALKI",num(row.wDmg)],["Kartoteka",num(row.pDmg)]]}/>
    <small>Zapisane liczby są uwzględniane także z ostrzeżeniem OCR. Konflikty mogą wstrzymać ocenę.</small>
    <strong>Tydzień · LVL (Warszawa)</strong>
    <Metrics rows={[["WALKI · model okresu",lvl(row.weekWalk)],["COMMAND · BOSS",lvl(row.weekCommand)]]}/>
    <small>Kartoteka w aplikacji ma okres sezonowy, więc nie przypisujemy jej tygodnia.</small>
    {mode&&<><strong>Priorytet {mode} · od {date(model.priority.selection.from)}</strong>
     <Metrics rows={[["WALKI · wspólne dowody",mode==="LVL"?lvl(row.priorityExpected):num(row.priorityExpected)],["COMMAND · priorytet",mode==="LVL"?lvl(row.priorityValue,!row.priorityVerified):num(row.priorityValue)],...(mode==="DMG"?[["WALKI · suma zapisana w okresie",num(row.priorityRecorded)]]:[])]}/>
     <small>Priorytet używa zapisanych liczbowych obserwacji w swoim okresie; ostrzeżenie może blokować wyróżnienie.</small></>}
    <details><summary>Pomiary i przyczyny pominięć ({p.omitted})</summary>
     <p>{levelOmissionNote(p)||"Brak zapisanych powodów pominięć."}</p>
     {p.points.map((x,i)=><p key={i}>{date(x.ts)} · LVL {x.value} · {x.source==="activity"?"aktywność":"ranking"} {x.verified?"":x.uncertain?"· ostrzeżenie OCR":"· bez flagi"}</p>)}
     {p.omittedDetails?.map((x,i)=><p key={"omit-"+i}>{date(x.ts)} · {String(x.battleId)} · {x.reason}</p>)}
    </details>
   </>}
   <small>Zgodność modelu nie dowodzi poprawności odczytów źródłowych. Porównaj z aktualnym WALKI w aplikacji; nie porównuj tygodnia z całym sezonem.</small>
  </>}
 </section>;
}
function Demo(){
 const [sample,setSample]=useState("normal"),[source,setSource]=useState("synthetic"),[loaded,setLoaded]=useState(null),[mode,setMode]=useState("LVL"),[role,setRole]=useState("admin"),[profile,setProfile]=useState(""),[route,setRoute]=useState(""),[saved,setSaved]=useState(0),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[override,setOverride]=useState(null);
 const generation=useRef(0),input=useRef(null);
 const synthetic=useMemo(()=>demoData(sample),[sample]),active=source==="real"?loaded:synthetic;
 const current=useMemo(()=>active?(override?{...active.data,warStrategyV1:override.state}:applyStrategy(active,mode)):null,[active,mode,override]);
 const anchor=override?.now??active?.now??now;
 const ready=source==="real"?!!loaded:sample!=="sync";
 const model=useMemo(()=>current?buildComparison(current,anchor,ready):null,[current,anchor,ready]);
 const reset=()=>{
  generation.current++;setOverride(null);setLoaded(null);setBusy(false);setMessage("");setProfile("");setRoute("");setSaved(0);setMode("LVL");setSource("synthetic");if(input.current)input.current.value="";
 };
 const chooseSource=e=>{reset();setSource(e.target.value);if(e.target.value==="real")setMode("saved");};
 const load=async e=>{
  const file=e.target.files?.[0],ticket=++generation.current;setOverride(null);setLoaded(null);setProfile("");setRoute("");setSaved(0);setMessage("");setMode("saved");
  if(!file){setBusy(false);return;}
  setBusy(true);
  try{
   if(file.size>MAX_BACKUP_BYTES)throw Error("Limit pliku: 20 MB.");
   const data=loadWarBackup(await file.text());
   if(ticket!==generation.current)return;
   setLoaded(data);setMessage("Wczytano lokalnie. Brak zapisu i połączenia.");
  }catch(err){if(ticket===generation.current)setMessage(err.message||"Nieprawidłowy backup.");}
  finally{if(ticket===generation.current){setBusy(false);if(input.current)input.current.value="";}}
 };
 const clock=useMemo(()=>()=>anchor,[anchor]);
 return <main className="demo-shell">
  <div className="demo-controls">
   <strong>COMMAND 2.2 REAL DATA · TEST OFFLINE</strong>
   <label>Tryb danych<select aria-label="Tryb danych" value={source} onChange={chooseSource}><option value="synthetic">SYNTHETIC · próbka</option><option value="real">REAL DATA · backup</option></select></label>
   {source==="synthetic"?<label>Próbka<select aria-label="Próbka" value={sample} onChange={e=>{setOverride(null);setSample(e.target.value);setProfile("");setRoute("");}}><option value="normal">Pewne przyrosty</option><option value="legacy">Odczyt bez flagi</option><option value="empty">Brak walk</option><option value="sync">Synchronizacja</option></select></label>:<>
    <label>Backup FAMILY JSON<input aria-label="Backup FAMILY JSON" ref={input} type="file" accept=".json,application/json" onChange={load}/></label>
    <small>Wybierz plik na urządzeniu. Nie wysyłaj go tutaj ani na serwer. Import tylko do pamięci; reset usuwa dane.</small>
    {busy&&<p role="status">Odczyt pliku…</p>}{message&&<p role="status" data-testid="import-status">{message}</p>}
    <button type="button" onClick={reset}>Usuń dane i wróć do próbki</button>
   </>}
   {active&&<>
    <label>Strategia<select aria-label="Strategia" value={mode} onChange={e=>{setOverride(null);setMode(e.target.value);setRoute("");}}><option value="saved">Zapisana w danych (brak = neutralnie)</option><option value="DMG">Symulacja DMG · cały sezon</option><option value="LVL">Symulacja LVL · cały sezon</option><option value="none">Neutralna</option></select></label>
    <small>{mode==="DMG"||mode==="LVL"?"Symulacja lokalna, od pierwszej walki w backupie; nie zmienia zapisanej strategii.":"Brak strategii nie jest automatycznie DMG ani LVL."}</small>
    <label>Rola<select aria-label="Rola" value={role} onChange={e=>{setRole(e.target.value);setRoute("");setProfile("");}}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
    <small>Stan: {date(active.now)} · {current.walki.length} walk · {current.czlonkowie.length} graczy{!active.historyReady?" · brak potwierdzonej historii wymian":""}</small>
   </>}
   <small>SHA kandydata: {__FAMILY_CANDIDATE_SHA__.slice(0,8)} · Widoki COMMAND i INTELLIGENCE rzeczywiste; WALKI, kartoteka i RAPORT: rzeczywiste obliczenia bez pełnych ekranów. Zapis ustawień, nawigacja i kalendarz tylko lokalnie.</small>
  </div>
  {active&&role!=="czlonek"&&<>
   <CommandCenter user={{rola:role,login:"Dowódca testowy"}} data={current} history={active.history??[]} gangReady={ready} rosterReady={ready} historyReady={ready&&active.historyReady} clock={clock} warStatistics={model.statistics} onNavigate={(...args)=>{setRoute(args.join("|"));}} onOpenProfile={name=>{setProfile(name);setRoute("");requestAnimationFrame(()=>document.getElementById("comparison")?.scrollIntoView({block:"start"}));}} onSaveStrategy={async request=>{setOverride(simulateSettings(current,request,role,anchor));return true;}} onSaveCalendar={async()=>{setSaved(x=>x+1);return true;}}>
    <p>Pełny Dashboard dostępny w aplikacji. Tutaj wyłącznie symulacja rozwinięcia.</p>
   </CommandCenter>
   <div id="comparison"><Evidence model={model} selected={profile} setSelected={setProfile} roster={current.czlonkowie}/></div>
   {route&&<section className="demo-evidence" aria-label="Symulacja nawigacji"><strong>Przejście w aplikacji</strong><p data-testid="route">{route}</p><button onClick={()=>setRoute("")}>Zamknij podgląd przejścia</button>{route==="raport|intelligence"&&<IntelligenceView strategyState={current.warStrategyV1} roster={current.czlonkowie} walki={current.walki} history={active.history??[]} active={current.aktywnaWymiana} ready={ready&&active.historyReady} clock={clock}/>}</section>}
   {saved>0&&<p data-testid="saved">Zapis lokalny (symulacja): {saved}</p>}
  </>}
  {active&&role==="czlonek"&&<p>COMMAND niedostępny dla członka.</p>}
 </main>;
}
createRoot(document.getElementById("root")).render(<Demo/>);
