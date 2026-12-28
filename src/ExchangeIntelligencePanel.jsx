import React,{useEffect,useMemo,useRef,useState} from 'react';
import {exchangeAnalyticsRequest} from './exchangeIntelligenceCapture.mjs';
import {prepareInsightRecords,selectInsightRecords,analyzeExchangeInsights} from './exchangeIntelligenceInsights.mjs';
import ExchangeIntelligenceInsights from './ExchangeIntelligenceInsights';
import {canUseGenerators} from './familyGenerators.mjs';
import './exchangeIntelligence.css';
const KINDS=[['złote','Złote'],['diamentowe','Diamentowe'],['event','EVENT']];
const PERIODS=[['7','7 wymian'],['30','30 wymian'],['season','Sezon']];
const number=n=>n===null||n===undefined?'—':Number(n).toLocaleString('pl-PL');
const percent=n=>n===null?'—':(100*n).toLocaleString('pl-PL',{maximumFractionDigits:1})+'%';
const date=n=>new Date(n).toLocaleDateString('pl-PL',{timeZone:'Europe/Warsaw'});
function Stat({name,value,detail}){
 return <div className="ei-stat"><span>{name}</span><strong>{value}</strong><small>{detail}</small></div>;
}
export function ExchangeAnalyticsContent({data}){
 const [kind,setKind]=useState('złote'),[period,setPeriod]=useState('30');
 const prepared=useMemo(()=>prepareInsightRecords(data.records),[data.records]);
 const records=useMemo(()=>selectInsightRecords(prepared,{kind,period,seasonId:data.seasonId}),[prepared,kind,period,data.seasonId]);
 const analysis=useMemo(()=>analyzeExchangeInsights(records,kind),[records,kind]);
 const {summary}=analysis;
 const {realization:r,planned:p}=summary;
 const value=(m)=>number(m.total);
 return <div className="ei-content">
  <div className="ei-switch" role="group" aria-label="Typ wymiany">{KINDS.map(([id,label])=><button type="button" key={id} aria-pressed={kind===id} onClick={()=>setKind(id)}>{label}</button>)}</div>
  <div className="ei-switch" role="group" aria-label="Okres analizy">{PERIODS.map(([id,label])=><button type="button" key={id} aria-pressed={period===id} onClick={()=>setPeriod(id)}>{label}</button>)}</div>
  {data.recentUntracked===null&&<p role="status">Brak dostępu do wiarygodnej historii pomocniczej; pokrycie archiwum nieznane.</p>}
  {data.recovered>0&&<p role="status">Odzyskano {data.recovered} zakończeń z historii. Pierwotne plany pozostają nieznane.</p>}
  {data.recentUntracked>0&&<p role="status">{data.recentUntracked} zakończonych rozpisek z ostatniej historii nadal jest poza dziennikiem.</p>}
  {data.truncated&&<p role="status">Wyświetlono ostatnie maks. 200 zapisów. Starsze pozostają w archiwum.</p>}
  {period==='season'&&!data.seasonId&&<p role="status">Brak potwierdzonego sezonu. Wybierz 7 lub 30 wymian.</p>}
  {(data.rejected>0||data.conflicts>0||data.pending>0)&&<p role="status">Archiwum: {number(data.rejected)} odrzuconych, {number(data.conflicts)} konfliktów, {number(data.pending)} oczekujących na zgodny zapis zakończenia. To nie są zera.</p>}
  {(prepared.invalid>0||prepared.duplicates>0||prepared.conflicts>0)&&<p role="status">Lokalna walidacja całego archiwum: {prepared.invalid} nieprawidłowych, {prepared.duplicates} powtórzeń, {prepared.conflicts} konfliktów ID. Pominięto je przed filtrowaniem.</p>}
  {!summary.rounds?<p>Nie zgromadzono jeszcze danych w wybranym zakresie.</p>:<>
   <p>{summary.rounds} rozpisek · {summary.closed} zakończonych · {summary.open} w toku</p>
   <ExchangeIntelligenceInsights key={kind+period} analysis={analysis}/>
   <details className="ei-block"><summary>Statystyki wymian</summary>
   <div className="ei-grid">
    <Stat name="Potwierdzenia" value={percent(r.rate)} detail={r.covered?r.confirmed+' / '+(r.finalSends-r.unknown)+' ocenionych':'Brak zakończonych pomiarów'}/>
    <Stat name="Zaplanowane wysyłki" value={value(p.sends)} detail={p.sends.covered+' / '+p.sends.rounds+' rozpisek'}/>
    {kind!=='event'&&<Stat name="Przewidywane AMMO" value={value(p.ammo)} detail={p.ammo.covered+' / '+p.ammo.rounds+' planów'}/>}
    <Stat name="Zamknięte talie (plan)" value={value(p.decks)} detail={p.decks.covered+' / '+p.decks.rounds+' planów'}/>
    <Stat name="Planowane kręgi" value={value(p.circles)} detail={p.circles.covered+' / '+p.circles.rounds+' planów'}/>
    <Stat name="Gracze przygotowani do kręgu" value={value(p.prepared)} detail={p.prepared.covered+' / '+p.prepared.rounds+' planów'}/>
   </div>
   <p>Potwierdzenia: {number(r.unknown)} nieznanych, {number(r.unconfirmed)} niepotwierdzonych. Dane końcowe: {r.covered} / {r.closed} zakończonych. Korzyści z planów nie oznaczają odebranych nagród.</p>
   </details>
   <details className="ei-block"><summary>Historia rozpisek ({records.length})</summary>
    {records.map(x=><div className="ei-history" key={x.roundId}><strong>{date(x.publishedAt)} · {x.algorithm?.toUpperCase()??'Wersja nieznana'}</strong>
     <span>{x.closedAt===null?'W toku / brak zakończenia':x.final?x.final.confirmed+'/'+x.final.sends+' potwierdzonych':'Brak danych końcowych'}</span>
     <span>Plan: {number(x.plan?.sends)} wysyłek · {number(x.plan?.receivers)} odbiorców{kind!=='event'?' · '+number(x.plan?.ammo)+' AMMO':''}</span>
     {x.plan===null&&x.final&&<small>Z historii — brak pierwotnego planu.</small>}
     {x.strategy&&<small>Strategia: {x.strategy}</small>}
    </div>)}
   </details>
  </>}
  <p className="ei-foot">Pomiar z zapisanych rozpisek, nie z całego sezonu, jeśli brakuje danych. Porównania to metryki obliczone przez istniejący podgląd, nie niezależna weryfikacja nagród przez serwer.</p>
 </div>;
}
function Panel({loader}){
 const [data,setData]=useState(null),[status,setStatus]=useState('idle');
 const current=useRef(0);
 useEffect(()=>()=>{current.current++;},[]);
 const load=async()=>{const token=++current.current;setStatus('loading');
  try{const response=await loader({action:'list'});if(current.current!==token)return;
   if(response?.ok&&Array.isArray(response.records)){setData(response);setStatus('ready');}
   else{setData(null);setStatus(response?.code??'unavailable');}
  }catch{if(current.current===token){setData(null);setStatus('unavailable');}}
 };
 return <div className="ei-panel">
  <header><div><h3>Analiza wymian</h3><small>EXCHANGE INTELLIGENCE 2.0</small></div>
   <button type="button" onClick={load} disabled={status==='loading'}>{status==='ready'?'Odśwież':'Pobierz dane'}</button>
  </header>
  {status==='idle'&&<p>Pobierz dane, aby sprawdzić skuteczność rozpisek.</p>}
  {status==='loading'&&<p role="status">Pobieranie archiwum…</p>}
  {status==='session'&&<p role="alert">Sesja analityczna wygasła lub nie została utworzona. Wyloguj się i zaloguj ponownie jako admin lub zastępca.</p>}
  {status==='disabled'&&<p role="status">Archiwum nie jest jeszcze aktywne.</p>}
  {status==='unavailable'&&<p role="alert">Archiwum niedostępne. Nie wpływa to na publikację wymian.</p>}
  {status==='ready'&&data&&<ExchangeAnalyticsContent data={data}/>}
 </div>;
}
export default function ExchangeIntelligencePanel({user,loader=exchangeAnalyticsRequest}){
 const [open,setOpen]=useState(false);
 if(!canUseGenerators(user))return null;
 return <section className="ei-wrapper" aria-label="Analiza wymian"><button type="button" className="ei-open" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><strong>📊 Analiza wymian</strong><span>{open?'−':'+'}</span></button>{open&&<Panel loader={loader}/>}</section>;
}
