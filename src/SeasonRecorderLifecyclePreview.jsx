import React,{useState,useRef} from 'react';
import {LIFECYCLE_SCENARIOS,runLifecycleScenario,SEASON} from './seasonRecorderLifecycleDemo.mjs';
const k=n=>(n/1024).toFixed(2)+' KiB';
export default function SeasonRecorderLifecyclePreview(){
 const [mode,setMode]=useState('normal'),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const ref=useRef(null);
 async function execute(fn){if(ref.current==='busy')return;ref.current='busy';setBusy(true);setError('');try{await fn();}catch(e){setError('Symulacja nieudana: '+String(e.message||e));}finally{ref.current=null;setBusy(false);}}
 const start=()=>execute(async()=>{setResult(null);const x=await runLifecycleScenario(mode);setResult({...x,view:x.lab.inspect()});});
 const update=action=>execute(async()=>{if(!result)return;await action(result.lab);setResult({...result,view:result.lab.inspect()});});
 const v=result?.view;
 return <section className="sr-panel lifecycle-preview" aria-label="RECORDER LIFECYCLE LAB">
 <h2>RECORDER LIFECYCLE 1.0</h2><p className="sr-gold">LAB · OCHRONA HISTORII</p>
 <small>Wyłącznie fikcyjne operacje. Symulowana trwałość w pamięci, nie zapis na telefonie. Żadna operacja nie dotyka aplikacji ani Firebase.</small>
 <label htmlFor="lifecycle-mode">Scenariusz cyklu życia</label><select id="lifecycle-mode" value={mode} disabled={busy} onChange={e=>{setMode(e.target.value);setResult(null);setError('');}}>{Object.entries(LIFECYCLE_SCENARIOS).map(([id,label])=><option value={id} key={id}>{label}</option>)}</select>
 <button disabled={busy} onClick={start}>Uruchom symulację</button>
 {error&&<p className="sr-red">{error}</p>}
 {v&&<div data-testid="lifecycle-result" aria-live="polite">
 <p className={v.audit.coverage==='complete'?'sr-green':'sr-gold'}><strong>{v.audit.coverage==='complete'?'Historia zgodna':'Historia niekompletna – priorytety neutralne'}</strong></p>
 <p>Operacja domenowa: {v.lastResult?.domainStatus??'brak'} · rewizja {v.revision}</p>
 {result.blocked&&<p className="sr-gold">Anulowanie odrzucone: istnieje deklaracja wysyłki. Runda pozostaje aktywna.</p>}
 <p>Aktywna runda: {v.active?.roundId??'brak'} · deklaracje: {v.active?.confirmed.length??0}</p>
 <p>Sezon: {v.seasonId} · archiwum: {v.archiveSeasonId}</p>
 {v.archiveRequired&&<p className="sr-gold">Wymagana archiwizacja. Nowe zapisy wstrzymane. Poprzedni sezon: {result.lab.auditFrozen(SEASON).coverage==='complete'?'zgodny':'niekompletny'}.</p>}
 <div className="lifecycle-kpis"><div><strong>{v.headSequence}</strong><small>zdarzenia sezonu</small></div><div><strong>{v.recordCount}</strong><small>rekordy łącznie</small></div><div><strong>{v.outboxCount}</strong><small>oczekujące zapisy</small></div></div>
 <p>JSON: {k(v.totalBytes)} · dziennik i metadane: {k(v.metadataBytes)} · kolejka: {k(v.outboxBytes)}</p>
 <p>Rozliczone rundy: {v.audit.observedRounds??0}. {v.audit.usableForPriority?'Dane zgodne w modelu – bez włączania priorytetów.':'Brak podstaw do użycia historii w algorytmie.'}</p>
 <details><summary>Dziennik bieżącego sezonu</summary>{v.journal.length?v.journal.map(e=><p key={e.sequence}>#{e.sequence} · {e.phase} · {e.eventId}</p>):<p>Brak zdarzeń.</p>}</details>
 <details><summary>Luki i stan odzyskiwania</summary>{v.audit.gaps.map((g,i)=><p key={i}>{g.reason}{g.eventId?' · '+g.eventId:''}</p>)}{v.lastResult?.statuses?.map((x,i)=><p key={'s'+i}>{x.status}</p>)}{v.lastResult?.flushed?.map((x,i)=><p key={'f'+i}>{x.status}</p>)}{!v.audit.gaps.length&&<p>Brak wykrytych luk bieżącego sezonu.</p>}</details>
 <button disabled={busy||!v.outboxCount} onClick={()=>update(l=>l.recover())}>Odzyskaj maks. 3 zapisy demo</button>
 <button disabled={busy} onClick={()=>update(l=>l.restart())}>Symuluj ponowne uruchomienie</button>
 <small>Restart kopiuje symulowany stan. Brak trwałego magazynu, autoryzacji produkcyjnej i kasowania.</small>
 </div>}
 </section>;
}
