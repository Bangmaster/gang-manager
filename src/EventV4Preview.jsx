import React,{useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {makeEventPublicationRequest,EVENT_V4_PUBLICATION_MAX_AGE} from './eventV4Publication.mjs';
import {prepareEventPreview} from './eventV4PreviewInput.mjs';
import {startEventPreview} from './eventV4PreviewController.mjs';
import {demoFixture} from './eventV4Demo.mjs';
import './eventV4Preview.css';
import {RequestedCards,strategyNames} from './TradeStrategySettings';
import ExchangeSummary from './ExchangeSummary';
import EventV1Comparison from './EventV1Comparison';
import {eventReport} from './exchangeSummary.mjs';
import {analyticsPlan,analyticsComparison,analyticsDiagnostics} from './exchangeIntelligenceCapture.mjs';
import {polishCount} from './eventV4LiveData.mjs';
import {eventFairPlayers} from './eventFairHistory.mjs';
import OrdinaryDonorCheck,{NonSenderMark} from './OrdinaryDonorCheck';
const makeWorker=()=>new Worker(new URL('./eventV4Preview.worker.js',import.meta.url),{type:'module'});
function Result({data,prepared,live=false,workerFactory=makeWorker,baselineWorkerFactory,publication,fairTrade,fairAdmin,donorCheck}){
 const names=new Map(data.members.map(p=>[String(p.id),p.nazwa])),decks=new Map(data.eventData.talieEvent.map(t=>[String(t.id),t.nazwa]));
 const [status,setStatus]=useState('idle'),[result,setResult]=useState(null),[error,setError]=useState('');
 const job=useRef(null),publishing=useRef(false),baseline=useRef(null);
 const onBaselineReport=useCallback(report=>{baseline.current=report;},[]);
 const [request,setRequest]=useState(null),[publishError,setPublishError]=useState(''),[busy,setBusy]=useState(false),[published,setPublished]=useState(false),[expired,setExpired]=useState(false);
 useEffect(()=>{
  if(!request)return;
  const timer=setTimeout(()=>setExpired(true),Math.max(0,request.signalAt+EVENT_V4_PUBLICATION_MAX_AGE-Date.now()));
  return ()=>clearTimeout(timer);
 },[request]);
 const publish=async()=>{
  if(publishing.current||!request||!publication||expired||published)return;
  if(Date.now()-request.signalAt>EVENT_V4_PUBLICATION_MAX_AGE){setExpired(true);return;}
  if(!window.confirm('Opublikować tę rozpiskę EVENT V4 dla całego gangu?'))return;
  publishing.current=true;setBusy(true);setPublishError('');
  try{
   if(await publication.send(request,{algorithm:'event-v4',plan:analyticsPlan(summary,'event'),comparison:analyticsComparison(baseline.current,summary,'event'),details:analyticsDiagnostics(baseline.current,summary,'event-v4','event',request.filters?.requestedCounts)})!==true)throw Error('Nie udało się potwierdzić publikacji.');
   setPublished(true);setRequest(null);
  }catch(e){setRequest(null);setPublishError((e?.message||'Nie udało się opublikować.')+' Sprawdź aktywną wymianę i wygeneruj nowy podgląd przed ponowieniem.');}
  finally{publishing.current=false;setBusy(false);}
 };
 const invalidate=useCallback(()=>{const j=job.current;job.current=null;j?.cancel();},[]);
 useLayoutEffect(()=>invalidate,[invalidate]);
 const start=()=>{
  if(job.current||publishing.current)return;
  baseline.current=null;setResult(null);setError('');setRequest(null);setPublishError('');setExpired(false);setPublished(false);
  // Capture the exact source at worker start, never reconstruct from later state.
  const frozen=publication?JSON.parse(JSON.stringify(publication.source)):null;
  const frozenInput=JSON.parse(JSON.stringify(prepared.input));
  setStatus('running');const j=startEventPreview(frozenInput,{workerFactory,waitStreak:fairTrade?.waitStreak??{}});job.current=j;
  j.promise.then(out=>{
   if(job.current!==j)return;job.current=null;setStatus(out.status);setResult(out.result);setError(out.error||'');
   if(frozen&&out.status==='done'&&out.result?.rows.length){
    try{setRequest(makeEventPublicationRequest({...frozen,filters:{receiverIds:frozenInput.receiverIds,donorIds:frozenInput.donorIds,activeDeckIds:frozenInput.activeDeckIds,receiveLimits:frozenInput.receiveLimits,lastRound:frozenInput.lastRound,...(frozenInput.strategy?{strategy:frozenInput.strategy,requestedCounts:frozenInput.requestedCounts??{}}:{})},previewInput:frozenInput,rows:out.result.rows}));}
    catch(e){setPublishError(e.message);}
   }
  });
 };
 const cancel=()=>{invalidate();setResult(null);setStatus('cancelled');};
 const s=result?.score;
 let summary=null,summaryError='';
 if(result)try{summary=eventReport(data,prepared.input,result.rows);}catch(err){summaryError=err.message;}
 return <>
  <p>{live?(prepared.verifiedMembers>0?<>Zaangażowanie: {prepared.verifiedMembers} / {data.members.length} potwierdzonych okresów członkostwa. Wkład bojowy neutralny.</>:'Zaangażowanie neutralne (0,5) — brak zweryfikowanej historii członkostwa. Wkład bojowy neutralny.'):<>Zaangażowanie: {prepared.verifiedMembers} / {data.members.length} zweryfikowanych tożsamości w symulacji. Wkład bojowy neutralny.</>}</p>
  {live&&prepared.verifiedMembers>0&&<details className="ev4-review-panel"><summary>Indeks zaangażowania</summary><p>Wartość 0,5 może oznaczać brak wystarczających danych lub wynik neutralny; to nie kara.</p>{data.members.map(p=><div className="ev4-row" key={p.id}>{p.nazwa} · {Number(prepared.input.engagement[String(p.id)]).toLocaleString('pl-PL',{minimumFractionDigits:2,maximumFractionDigits:3})} {prepared.signal.approvedIds.includes(String(p.id))?'(okres potwierdzony)':'(neutralny)'}</div>)}</details>}
  {fairAdmin&&donorCheck&&<OrdinaryDonorCheck {...donorCheck} kind="event" disabled={busy}/>}
  {fairAdmin&&prepared.input.strategy==='balanced'&&<FairTradePanel input={prepared.input} data={data} fairTrade={fairTrade} result={result} nonSenders={donorCheck?.players}/>}
  <div className="ev4-actions"><button onClick={start} disabled={status==='running'||busy||published}>Generuj podgląd</button>{status==='running'&&<button onClick={cancel}>Anuluj</button>}</div>
  <p role="status" aria-live="polite">{{idle:'Gotowy do obliczeń',running:'Obliczam w workerze…',done:'Podgląd gotowy',cancelled:'Anulowano',timeout:'Limit czasu',error:'Błąd obliczeń'}[status]}</p>
  {error&&<p role="alert">{error}</p>}
  {s&&<div data-testid="ev4-result">
   {prepared.input.strategy&&<p>Strategia: {strategyNames[prepared.input.strategy]}</p>}
   <RequestedCards members={data.members} targets={prepared.input.requestedCounts??{}} received={Object.fromEntries(s.received.map(x=>[x.memberId,x.count]))}/>
   <div className="ev4-stats"><div><strong>{s.circles}</strong><span>Kręgi</span></div><div><strong>{s.closures.length}</strong><span>Talie</span></div><div><strong>{s.sends}</strong><span>Wysyłki</span></div></div>
   <p>{result.search.globalOptimalityProven?'Optimum dla tego modelu potwierdzone.':'Najlepszy znaleziony wynik; bez gwarancji optimum.'}</p>
   {result.search.strategyGuard&&<p className="ev4-gold">Ochrona priorytetów: porównano wariant neutralny i z zaangażowaniem.{result.search.strategyGuard.selected==='neutral-baseline'?' Zachowano lepszy wariant neutralny.':''}</p>}
   <h3>Priorytety nagród</h3><div className="ev4-tiers">{s.closedByPriority.map(t=><div key={t.priority}><span>{t.priority.toLocaleString('pl-PL')}</span><strong>{polishCount(t.count,'talia','talie','talii')}</strong></div>)}</div>
   {summaryError?<p role="alert">Podsumowanie niedostępne: {summaryError}</p>:<ExchangeSummary report={summary}/>}
   {summary&&(workerFactory===makeWorker||baselineWorkerFactory)&&<EventV1Comparison key={JSON.stringify(result.rows)} data={data} input={prepared.input} current={summary} workerFactory={baselineWorkerFactory} onReport={onBaselineReport}/>}
   {publication&&<div className="ev4-publish">
    <button disabled={!request||busy||expired||published} onClick={publish}>{busy?'Publikowanie…':'Opublikuj EVENT V4'}</button>
    {expired&&<p role="alert">Podgląd wygasł. Wygeneruj go ponownie.</p>}
    {published&&<p role="status">Rozpiska zapisana na serwerze.</p>}
    {!result.rows.length&&<p>Brak wysyłek do publikacji.</p>}
   </div>}
   {publishError&&<p role="alert">{publishError}</p>}
   <h3>Rozpiska</h3>{result.rows.map(r=><div className="ev4-row" key={r.donorId}><strong>{names.get(r.donorId)} → {names.get(r.receiverId)}</strong><span>{decks.get(r.deckId)} · {r.card}</span></div>)}
  </div>}
 </>;
}
function FairTradePanel({input,data,fairTrade,result,nonSenders=[]}){
 const idle=new Map(nonSenders.map(p=>[p.id,p.state]));
 const streak=fairTrade?.waitStreak??{},players=eventFairPlayers(input),names=new Map(data.members.map(p=>[String(p.id),p.nazwa]));
 const received=new Map((result?.score.received??[]).map(r=>[r.memberId,r.count]));
 const rows=players.filter(p=>p.missing>0&&((streak[p.id]??0)>0||(!input.lastRound&&[5,6].includes(p.missing))))
  .sort((a,b)=>(streak[b.id]??0)-(streak[a.id]??0)||a.missing-b.missing||a.id.localeCompare(b.id));
 return <div className="ev4-fair" aria-label="FAIR TRADE" data-testid="event-fair-trade">
  <h3>⚖️ FAIR TRADE · SMART CIRCLE</h3>
  <p>SMART BALANCE chroni liczbę domknięć na każdym poziomie powyżej 4k względem planu bazowego. Dodatkowy przygotowany krąg może kosztować najwyżej jedno domknięcie do 4k. Historia rozstrzyga równoważne wyniki.</p>
  <p>{fairTrade?.ready?`${fairTrade.rounds} zakończonych wymian EVENT w dostępnej historii.`:fairTrade?.reason??'Brak potwierdzonej historii.'} Licznik oznacza rundy bez potwierdzonej wysyłki do gracza, nie liczbę zmarnowanych okazji.</p>
  {rows.length===0&&<p>Brak rozpoznanych pomijanych graczy lub kręgów do przygotowania.</p>}
  {rows.map(p=>{const n=received.get(p.id)??0,near=!input.lastRound&&[5,6].includes(p.missing);return <div className="ev4-fair-row" key={p.id}>
   <div><strong>{names.get(p.id)}</strong><small>Brakuje {p.missing} kart · {p.available?`${p.available} dostępnych kart`:'brak dostępnej karty'}{near?' · cel: 4':''}</small><NonSenderMark state={idle.get(p.id)}/></div>
   <span className={(streak[p.id]??0)>=3?'ev4-fair-warn':''}>{Object.prototype.hasOwnProperty.call(streak,p.id)?`${streak[p.id]} bez kart`:'brak historii'}</span>
   {result&&n>0&&<small className="ev4-fair-result">Przydzielono {n} · {near&&p.missing-n<=4?'krąg przygotowany w podglądzie':`pozostanie ${p.missing-n}`}</small>}
  </div>;})}
  {input.lastRound&&<p>Ostatnia wymiana: przygotowanie kręgów wyłączone.</p>}
 </div>;
}
export default function EventV4Preview({data,live=false,source='live',workerFactory,baselineWorkerFactory,publication,fairTrade,fairAdmin=false,donorCheck}){
 const [lastRound,setLastRound]=useState(false);
 let prepared,error;
 try{prepared=prepareEventPreview({...data,lastRound});}catch(e){error=e.message;}
 return <section className="ev4-preview"><h2>🃏 FAMILY EVENT V4</h2><p className="ev4-gold">PRIORITY ENGINE • {live?(source==='backup'?'OFFLINE BACKUP':'LIVE PREVIEW'):'LAB'}</p><p>{live?(source==='backup'?'Podgląd lokalnego backupu — nie jest bieżącym stanem Firebase.':(publication?'Podgląd rzeczywistych danych — publikacja po osobnym zatwierdzeniu.':'Podgląd rzeczywistych danych — bez publikacji i zapisu.')):'Symulacja. Brak publikacji i zapisu do Firebase.'} Priorytety nie oznaczają AMMO.</p>
 <p>Limit: 3 karty na odbiorcę, 4 wyłącznie przy domknięciu całego kręgu czterema kartami.</p>
 <label className="ev4-switch"><input type="checkbox" checked={lastRound} onChange={e=>setLastRound(e.target.checked)}/> Ostatnia wymiana eventu</label><p>{lastRound?(data.strategy==='balanced'?'FINAŁ — bez premii za przygotowanie talii i kręgów.':'FINAŁ — bez premii za przygotowanie talii.'):(data.strategy==='balanced'?'STANDARD — domykanie i przygotowanie kręgów (5–6 brakujących kart).':'STANDARD — uwzględnia przygotowanie następnych talii.')}</p>
 {error?<p role="alert">{error}</p>:<Result key={JSON.stringify([prepared.input,data.members.map(p=>[p.id,p.nazwa]),data.sourceRevision??null,prepared.signal.approvedIds,prepared.signal.acceptedIdentityRows,prepared.signal.identityIssues,prepared.signal.identityEvidenceRevision,publication?.revision??null,data.strategy==='balanced'?fairTrade?.waitStreak??{}:null])} data={data} prepared={prepared} live={live} workerFactory={workerFactory} baselineWorkerFactory={baselineWorkerFactory} publication={publication} fairTrade={fairTrade} fairAdmin={fairAdmin} donorCheck={donorCheck}/>}
 </section>;
}
export function EventV4Demo(){
 const [data,setData]=useState(demoFixture);
 return <main className="ev4-demo"><button onClick={()=>setData(d=>({...d,eventData:{...d.eventData,eventEpoch:d.eventData.eventEpoch+'-next'}}))}>Zmień epokę (fixture)</button><EventV4Preview data={data}/></main>;
}
