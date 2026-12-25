import React,{useEffect,useRef,useState} from 'react';
import ReactDOM from 'react-dom/client';
import ExchangeSummary from '../src/ExchangeSummary';
import {loadRealBackup,makeComparison,compareReports,suggestedSeasonStart} from './event-real-data-core.mjs';
import {startComparison} from './event-real-data-workers.mjs';
import {syntheticBackup} from './event-real-data-fixture.mjs';
import {EVENT_BACKUP_MAX_BYTES} from '../src/eventV4Backup.mjs';

/* global __FAMILY_REAL_WORKERS__, __FAMILY_CANDIDATE_SHA__, __FAMILY_PRODUCTION_SHA__ */
const versions=['V1','Produkcja','Kandydat'];
const shas=[__FAMILY_PRODUCTION_SHA__,__FAMILY_PRODUCTION_SHA__,__FAMILY_CANDIDATE_SHA__];
const sources=__FAMILY_REAL_WORKERS__;
const fmt=n=>n.toLocaleString('pl-PL');
function Result({results,snapshot}){
 const reports=results.map(r=>r.report);
 const [v1,prod,cand]=reports;
 const difference=prod&&cand?compareReports(prod,cand):null;
 const tiers=[...new Set(reports.filter(Boolean).flatMap(r=>r.score.closedByPriority.map(t=>t.priority)))].sort((a,b)=>b-a);
 const metrics=[['Kręgi',r=>r.circles],['Wysyłki',r=>r.sends],['Odbiorcy',r=>r.receivers],['Maks. kart',r=>r.maxReceived],['Talie',r=>r.closures.length],['Przygot. kręgi',r=>r.prepared],...tiers.map(t=>['Priorytet '+fmt(t),r=>r.score.closedByPriority.find(x=>x.priority===t)?.count??0])];
 return <section className="rd-panel"><h2>Wyniki porównania</h2>
  {results.map((r,i)=><p key={i} className={r.status==='done'?'rd-ok':'rd-error'}>{versions[i]}: {r.status==='done'?'plan legalny wg wspólnego walidatora':r.status==='timeout'?'limit czasu':r.status==='cancelled'?'anulowano':'wynik niedostępny'}{r.error?' — '+r.error:''}</p>)}
  <table className="rd-table"><thead><tr><th>Metryka</th>{versions.map(v=><th key={v}>{v==='Produkcja'?'Prod.':v==='Kandydat'?'Kand.':v}</th>)}</tr></thead><tbody>
  {metrics.map(([label,fn])=><tr key={label}><th scope="row">{label}</th>{reports.map((r,i)=><td key={i}>{r?fn(r):'—'}</td>)}</tr>)}
  </tbody></table>
  {difference?<div className="rd-result" role="status">
   {shas[1]===shas[2]?<strong className={difference.same?'rd-ok':'rd-error'}>{difference.same?'PARYTET SHA — identyczne rozpiski V4':'UWAGA: różne rozpiski tego samego SHA'}</strong>:<strong>{difference.same?'Identyczne przydziały V4':'Różne przydziały V4'}</strong>}
   {difference.regressions.length>0?<p className="rd-error">Utracone domknięcia: {difference.regressions.map(x=>fmt(x.priority)+': −'+x.loss).join(', ')}</p>:<p>Brak spadku liczby domknięć w poszczególnych poziomach względem produkcji.</p>}
   <p>Różnica kręgów: {difference.circles}; wysyłek: {difference.sends}. Nie jest to dowód optimum.</p>
  </div>:<p className="rd-error">Nie można ocenić różnicy produkcja–kandydat, gdy któregokolwiek wyniku brakuje.</p>}
  {snapshot.history?<p>Historia: {snapshot.history.rounds} rund, {snapshot.history.observed} osób z obserwacjami, {snapshot.history.approvals} zgodnych okresów członkostwa. Brak obserwacji ≠ brak oczekiwania.</p>:<p>Porównanie neutralne — historia wyłączona.</p>}
  {results.map((r,i)=>r.report&&<details key={i}><summary>Rozpiska — {versions[i]}</summary><ExchangeSummary report={r.report} label={versions[i]}/></details>)}
  {!v1&&<p>V1 nieporównywalny w tym przypadku. Nie zastępujemy wyniku zerem.</p>}
 </section>;
}
function App(){
 const [tab,setTab]=useState('synthetic'),[loaded,setLoaded]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState(null);
 const [mode,setMode]=useState('neutral'),[start,setStart]=useState(''),[confirmed,setConfirmed]=useState(false),[lastRound,setLastRound]=useState(false);
 const [excludedDonors,setExcludedDonors]=useState([]),[excludedReceivers,setExcludedReceivers]=useState([]),[excludedDecks,setExcludedDecks]=useState([]),[limits,setLimits]=useState({});
 const seq=useRef(0),job=useRef(null),file=useRef(null);
 const clear=()=>{seq.current++;job.current?.cancel();job.current=null;setLoaded(null);setResult(null);setError('');setBusy(false);setLoading(false);setMode('neutral');setStart('');setConfirmed(false);setLastRound(false);setExcludedDonors([]);setExcludedReceivers([]);setExcludedDecks([]);setLimits({});if(file.current)file.current.value='';};
 useEffect(()=>()=>{seq.current++;job.current?.cancel();},[]);
 const changeTab=t=>{clear();setTab(t);};
 const install=text=>setLoaded(loadRealBackup(text));
 const synthetic=()=>{clear();try{install(JSON.stringify(syntheticBackup()));}catch(e){setError(e.message);}};
 const importFile=async e=>{
  const selected=e.target.files?.[0];clear();if(!selected)return;
  const token=seq.current;setLoading(true);
  try{if(selected.size>EVENT_BACKUP_MAX_BYTES)throw Error('Plik przekracza 20 MB.');const text=await selected.text();if(token===seq.current)install(text);}
  catch(e){if(token===seq.current)setError(e.message||'Nie można wczytać pliku.');}finally{if(token===seq.current)setLoading(false);}
 };
 const change=fn=>{setResult(null);setError('');fn();};
 const toggle=(list,set,id)=>change(()=>set(list.includes(id)?list.filter(x=>x!==id):[...list,id]));
 const run=()=>{
  if(!loaded||job.current)return;
  setError('');setResult(null);
  try{
   const members=loaded.prepared.data.members.map(p=>String(p.id)),decks=loaded.prepared.data.eventData.talieEvent.map(t=>String(t.id));
   const snapshot=makeComparison(loaded,{mode,start,confirmed,lastRound,receiverIds:members.filter(i=>!excludedReceivers.includes(i)),donorIds:members.filter(i=>!excludedDonors.includes(i)),activeDeckIds:decks.filter(i=>!excludedDecks.includes(i)),receiveLimits:limits});
   const token=++seq.current;setBusy(true);const j=startComparison(snapshot,sources);job.current=j;
   j.promise.then(results=>{if(token!==seq.current)return;job.current=null;setBusy(false);setResult({results,snapshot});});
  }catch(e){setBusy(false);setError(e.message);}
 };
 const cancel=()=>{seq.current++;job.current?.cancel();job.current=null;setBusy(false);setResult(null);setError('Obliczenia anulowane.');};
 const data=loaded?.prepared.data,suggested=loaded?suggestedSeasonStart(loaded):null;
 return <main className="rd-main">
  <header className="rd-panel rd-head"><h1>🛡️ FAMILY SMART TESTER 2.0</h1><p>REAL DATA MODE · EVENT V4 BALANCED</p><p className="rd-ok">Offline · brak Firebase, publikacji i zapisu</p>
  <div className="rd-tabs">{[['synthetic','SYNTHETIC'],['real','REAL DATA']].map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>changeTab(id)}>{label}</button>)}</div></header>
  <section className="rd-panel"><h2>{tab==='real'?'Wczytaj backup FAMILY':'Dane syntetyczne'}</h2>
   {tab==='real'?<label>Backup JSON 2.0 (maks. 20 MB)<input ref={file} type="file" accept=".json,application/json" onChange={importFile}/></label>:<><p>Kontrolowana próbka testowa. Nie zastępuje wcześniejszego testera 12 scenariuszy.</p><button onClick={synthetic}>Wczytaj próbkę syntetyczną</button></>}
   <p>Plik pozostaje na urządzeniu w pamięci sesji. Zrzuty wyników udostępniaj tylko bez prywatnych danych.</p>
   <button onClick={clear}>Wyczyść wszystkie dane</button>
   {loading&&<p role="status">Odczyt pliku…</p>}
   {loaded&&<div className="rd-ok" role="status">Backup poprawny strukturalnie · {data.members.length} osób · {data.eventData.talieEvent.length} talii<br/>Eksport: {new Date(loaded.prepared.date).toLocaleString('pl-PL')}</div>}
   {loaded&&<><p>Eksport nie jest atomową migawką serwera; aktualność niezweryfikowana. Nie wysyłaj kart z testera.</p>{loaded.prepared.active&&<p className="rd-warn">Backup zawiera aktywną wymianę — test nie uwzględnia rezerwacji i nie może służyć do publikacji.</p>}</>}
  </section>
  {loaded&&<section className="rd-panel"><h2>Ustawienia porównania</h2>
   <fieldset disabled={busy}>
    <legend>Tryb danych</legend>
    <div className="rd-tabs"><button type="button" aria-pressed={mode==='neutral'} onClick={()=>change(()=>setMode('neutral'))}>NEUTRAL</button><button type="button" aria-pressed={mode==='history'} onClick={()=>change(()=>setMode('history'))}>HISTORY</button></div>
    {mode==='history'?<div className="rd-history"><p>Sezon: {loaded.seasonId??'brak'} · Archiwum: {loaded.history===null?'niedostępne':loaded.history.length+' wpisów'}</p>
     <label>Ręczny początek sezonu (ISO ze strefą)<input type="text" placeholder="RRRR-MM-DDTHH:MM:SS.sssZ" value={typeof start==='string'?start:''} onChange={e=>change(()=>{setStart(e.target.value);setConfirmed(false);})}/></label>
     {suggested!==null&&<><button type="button" onClick={()=>change(()=>{setStart(suggested);setConfirmed(false);})}>Użyj dokładnej daty z backupu</button><p>Propozycja z zapisanych okresów: {new Date(suggested).toISOString()} (UTC). To nie jest potwierdzenie serwera.</p></>}
     {typeof start==='number'&&<p className="rd-ok">Wybrano dokładny znacznik: {new Date(start).toISOString()} (UTC)</p>}
     <label className="rd-check"><input type="checkbox" checked={confirmed} onChange={e=>change(()=>setConfirmed(e.target.checked))}/>Potwierdzam datę sezonu i zapisane okresy członkostwa dla tego backupu.</label>
     <p>Brak lub konflikt historii blokuje ten tryb. Właściciel potwierdza dane tylko na urządzeniu, bez zgody serwerowej.</p>
    </div>:<p>Bez historii oczekiwania i zaangażowania. Neutralny wynik nie potwierdza całego FAIR TRADE.</p>}
    <label className="rd-check"><input type="checkbox" checked={lastRound} onChange={e=>change(()=>setLastRound(e.target.checked))}/>Ostatnia wymiana (FINAŁ)</label>
    <details><summary>Filtry i górne limity</summary><p>Brak ustawionego limitu = domyślny limit silnika. To górna granica, nie ręczne żądanie kart.</p>
     {data.members.map(p=>{const id=String(p.id);return <div className="rd-member" key={id}><strong>{p.nazwa}</strong>
      <label className="rd-check"><input type="checkbox" checked={!excludedDonors.includes(id)} onChange={()=>toggle(excludedDonors,setExcludedDonors,id)}/>Nadawca</label>
      <label className="rd-check"><input type="checkbox" checked={!excludedReceivers.includes(id)} onChange={()=>toggle(excludedReceivers,setExcludedReceivers,id)}/>Odbiorca</label>
      <label>Limit<select value={limits[id]??''} onChange={e=>change(()=>setLimits(old=>{const n={...old};if(e.target.value==='')delete n[id];else n[id]=Number(e.target.value);return n;}))}><option value="">Domyślny</option>{[0,1,2,3,4].map(n=><option key={n} value={n}>{n}</option>)}</select></label></div>;})}
     {data.eventData.talieEvent.map(t=><label key={t.id} className="rd-check"><input type="checkbox" checked={!excludedDecks.includes(String(t.id))} onChange={()=>toggle(excludedDecks,setExcludedDecks,String(t.id))}/>{t.nazwa}</label>)}
    </details>
   </fieldset>
   <p>V1 nie stosuje FINAŁ ani historii. Przy wyłączonych taliach V1 liczy własne cele na podzbiorze; wspólna ocena dotyczy pełnej kolekcji.</p>
   {busy?<button onClick={cancel}>Anuluj obliczenia</button>:<button className="rd-primary" onClick={run}>Uruchom porównanie</button>}
   {busy&&<p role="status">Obliczanie trzech niezależnych planów…</p>}
  </section>}
  {error&&<p className="rd-panel rd-error" role="alert">{error}</p>}
  {result&&<Result {...result}/>}
  <section className="rd-panel rd-sha"><h2>Przypięte wersje</h2>{versions.map((v,i)=><div key={v}><strong>{v}</strong><code>{shas[i]}</code></div>)}{shas[1]===shas[2]&&<p>Pilotaż parytetu: kandydat to ten sam SHA co produkcja. Nie testuje jeszcze nowej wersji algorytmu.</p>}</section>
 </main>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
