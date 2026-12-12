import React,{useCallback,useLayoutEffect,useRef,useState} from 'react';
import {prepareEventPreview} from './eventV4PreviewInput.mjs';
import {startEventPreview} from './eventV4PreviewController.mjs';
import {demoFixture} from './eventV4Demo.mjs';
import './eventV4Preview.css';
import {polishCount} from './eventV4LiveData.mjs';
const makeWorker=()=>new Worker(new URL('./eventV4Preview.worker.js',import.meta.url),{type:'module'});
function Result({data,prepared,live=false,workerFactory=makeWorker}){
 const names=new Map(data.members.map(p=>[String(p.id),p.nazwa])),decks=new Map(data.eventData.talieEvent.map(t=>[String(t.id),t.nazwa]));
 const [status,setStatus]=useState('idle'),[result,setResult]=useState(null),[error,setError]=useState('');
 const job=useRef(null);
 const invalidate=useCallback(()=>{const j=job.current;job.current=null;j?.cancel();},[]);
 useLayoutEffect(()=>invalidate,[invalidate]);
 const start=()=>{if(job.current)return;setResult(null);setError('');setStatus('running');const j=startEventPreview(prepared.input,{workerFactory});job.current=j;j.promise.then(out=>{if(job.current!==j)return;job.current=null;setStatus(out.status);setResult(out.result);setError(out.error||'');});};
 const cancel=()=>{invalidate();setResult(null);setStatus('cancelled');};
 const s=result?.score;
 return <>
  <p>{live?(prepared.verifiedMembers>0?<>Zaangażowanie: {prepared.verifiedMembers} / {data.members.length} potwierdzonych okresów członkostwa. Wkład bojowy neutralny.</>:'Zaangażowanie neutralne (0,5) — brak zweryfikowanej historii członkostwa. Wkład bojowy neutralny.'):<>Zaangażowanie: {prepared.verifiedMembers} / {data.members.length} zweryfikowanych tożsamości w symulacji. Wkład bojowy neutralny.</>}</p>
  {live&&prepared.verifiedMembers>0&&<details className="ev4-review-panel"><summary>Indeks zaangażowania</summary><p>Wartość 0,5 może oznaczać brak wystarczających danych lub wynik neutralny; to nie kara.</p>{data.members.map(p=><div className="ev4-row" key={p.id}>{p.nazwa} · {Number(prepared.input.engagement[String(p.id)]).toLocaleString('pl-PL',{minimumFractionDigits:2,maximumFractionDigits:3})} {prepared.signal.approvedIds.includes(String(p.id))?'(okres potwierdzony)':'(neutralny)'}</div>)}</details>}
  <div className="ev4-actions"><button onClick={start} disabled={status==='running'}>Generuj podgląd</button>{status==='running'&&<button onClick={cancel}>Anuluj</button>}</div>
  <p role="status" aria-live="polite">{{idle:'Gotowy do obliczeń',running:'Obliczam w workerze…',done:'Podgląd gotowy',cancelled:'Anulowano',timeout:'Limit czasu',error:'Błąd obliczeń'}[status]}</p>
  {error&&<p role="alert">{error}</p>}
  {s&&<div data-testid="ev4-result">
   <div className="ev4-stats"><div><strong>{s.circles}</strong><span>Kręgi</span></div><div><strong>{s.closures.length}</strong><span>Talie</span></div><div><strong>{s.sends}</strong><span>Wysyłki</span></div></div>
   <p>{result.search.globalOptimalityProven?'Optimum dla tego modelu potwierdzone.':'Najlepszy znaleziony wynik; bez gwarancji optimum.'}</p>
   {result.search.strategyGuard&&<p className="ev4-gold">Ochrona priorytetów: porównano wariant neutralny i z zaangażowaniem.{result.search.strategyGuard.selected==='neutral-baseline'?' Zachowano lepszy wariant neutralny.':''}</p>}
   <h3>Priorytety nagród</h3><div className="ev4-tiers">{s.closedByPriority.map(t=><div key={t.priority}><span>{t.priority.toLocaleString('pl-PL')}</span><strong>{polishCount(t.count,'talia','talie','talii')}</strong></div>)}</div>
   <h3>Odbiorcy</h3>{s.received.map(p=><div className="ev4-row" key={p.memberId}>{names.get(p.memberId)} · {polishCount(p.count,'karta','karty','kart')} {p.circleException&&<strong className="ev4-gold">👑 Wyjątek — pełny krąg</strong>}</div>)}
   <h3>Rozpiska</h3>{result.rows.map(r=><div className="ev4-row" key={r.donorId}><strong>{names.get(r.donorId)} → {names.get(r.receiverId)}</strong><span>{decks.get(r.deckId)} · {r.card}</span></div>)}
  </div>}
 </>;
}
export default function EventV4Preview({data,live=false,source='live',workerFactory}){
 const [lastRound,setLastRound]=useState(false);
 let prepared,error;
 try{prepared=prepareEventPreview({...data,lastRound});}catch(e){error=e.message;}
 return <section className="ev4-preview"><h2>🃏 FAMILY EVENT V4</h2><p className="ev4-gold">PRIORITY ENGINE • {live?(source==='backup'?'OFFLINE BACKUP':'LIVE PREVIEW'):'LAB'}</p><p>{live?(source==='backup'?'Podgląd lokalnego backupu — nie jest bieżącym stanem Firebase.':'Podgląd rzeczywistych danych — bez publikacji i zapisu.'):'Symulacja. Brak publikacji i zapisu do Firebase.'} Priorytety nie oznaczają AMMO.</p>
 <p>Limit: 3 karty na odbiorcę, 4 wyłącznie przy domknięciu całego kręgu czterema kartami.</p>
 <label className="ev4-switch"><input type="checkbox" checked={lastRound} onChange={e=>setLastRound(e.target.checked)}/> Ostatnia wymiana eventu</label><p>{lastRound?'FINAŁ — bez premii za przygotowanie talii.':'STANDARD — uwzględnia przygotowanie następnych talii.'}</p>
 {error?<p role="alert">{error}</p>:<Result key={JSON.stringify([prepared.input,data.members.map(p=>[p.id,p.nazwa]),data.sourceRevision??null,prepared.signal.approvedIds,prepared.signal.acceptedIdentityRows,prepared.signal.identityIssues,prepared.signal.identityEvidenceRevision])} data={data} prepared={prepared} live={live} workerFactory={workerFactory}/>}
 </section>;
}
export function EventV4Demo(){
 const [data,setData]=useState(demoFixture);
 return <main className="ev4-demo"><button onClick={()=>setData(d=>({...d,eventData:{...d.eventData,eventEpoch:d.eventData.eventEpoch+'-next'}}))}>Zmień epokę (fixture)</button><EventV4Preview data={data}/></main>;
}
