import React,{useEffect,useRef,useState} from 'react';
import {eventBaselineParams,baselineRows,eventReport} from './exchangeSummary.mjs';
import ExchangeSummary from './ExchangeSummary';
import {compareEventScores} from './eventV4Priority.mjs';
const defaultWorker=()=>new Worker('/algorytmWorker.js?v=20261206-event-circles');
export default function EventV1Comparison({data,input,current,workerFactory=defaultWorker,onReport}){
 const [state,setState]=useState({status:'idle'}),job=useRef(null);
 const stop=()=>{const j=job.current;if(j){job.current=null;clearTimeout(j.timer);j.worker.terminate();}};
 useEffect(()=>()=>{const j=job.current;if(j){job.current=null;clearTimeout(j.timer);j.worker.terminate();}},[]);
 const start=()=>{
  if(job.current)return;
  setState({status:'running'});
  try{
   const worker=workerFactory(),token='event-v1-comparison';
   const finish=next=>{if(job.current?.worker!==worker)return;stop();setState(next);};
   job.current={worker,timer:setTimeout(()=>finish({status:'error',error:'Limit czasu V1.'}),45000)};
   worker.onerror=()=>finish({status:'error',error:'Błąd workera V1.'});
   worker.onmessageerror=()=>finish({status:'error',error:'Nieprawidłowa odpowiedź V1.'});
   worker.onmessage=({data:response})=>{
    if(response?.id!==token)return;
    try{if(response.ok!==true)throw Error(response.error||'Błąd V1.');const rows=baselineRows(data,input,response.wynik?.planoweWymiany);finish({status:'done',report:eventReport(data,input,rows)});}
    catch(e){finish({status:'error',error:e.message});}
   };
   worker.postMessage({id:token,wersja:'v1',parametry:eventBaselineParams(data,input)});
  }catch(e){stop();setState({status:'error',error:e.message});}
 };
 const b=state.report;
 useEffect(()=>{onReport?.(b??null);},[b,onReport]);
 const cmp=b?compareEventScores(current.score.vector,b.score.vector):0;
 const difference=b?(current.circles!==b.circles?'Różnica kręgów: '+(current.circles-b.circles)+'.':current.score.closedByPriority.find(t=>t.count!==(b.score.closedByPriority.find(x=>x.priority===t.priority)?.count??0))):null;
 return <section className="unified-receivers"><h3>⚔️ V1 vs EVENT V4</h3>
  <p>Ta sama migawka kolekcji, filtry i górne limity. V1 priorytetowy bez sprawiedliwości; nie ma trybu FINAŁ ani indeksu zaangażowania. Przy wyłączonych taliach V1 liczy własne cele na ich podzbiorze; wyniki oceniamy na pełnej kolekcji.</p>
  <button disabled={state.status==='running'} onClick={start}>Porównaj z V1</button>{state.status==='running'&&<button onClick={()=>{stop();setState({status:'idle'});}}>Anuluj V1</button>}
  {state.status==='running'&&<p role="status">Obliczam V1…</p>}
  {state.error&&<p role="alert">Porównanie niedostępne: {state.error} Nie zmieniono rozpiski V4.</p>}
  {b&&<><table className="unified-compare"><thead><tr><th>Metryka</th><th>V1</th><th>V4</th></tr></thead><tbody>
   {['circles','sends','receivers','maxReceived'].map((k,i)=><tr key={k}><th scope="row">{['Kręgi','Wysyłki','Odbiorcy','Maks. kart'][i]}</th><td>{b[k]}</td><td>{current[k]}</td></tr>)}
   <tr><th scope="row">Talie</th><td>{b.closures.length}</td><td>{current.closures.length}</td></tr>
   {current.score.closedByPriority.map(t=><tr key={t.priority}><th scope="row">Priorytet {t.priority.toLocaleString('pl-PL')}</th><td>{b.score.closedByPriority.find(x=>x.priority===t.priority)?.count??0}</td><td>{t.count}</td></tr>)}
  </tbody></table><p>{cmp>0?'V4 wyżej według strategii EVENT V4.':cmp<0?'V1 wyżej według strategii EVENT V4 — sprawdź różnice.':'Remis według strategii EVENT V4.'} To porównanie, nie dowód optimum.</p>{difference&&<p>{typeof difference==='string'?difference:'Pierwszy różniący się poziom priorytetu: '+difference.priority.toLocaleString('pl-PL')+'.'}</p>}
   <details><summary>Rozpiska i korzyści V1</summary><ExchangeSummary report={b} label="V1"/></details></>}
 </section>;
}
