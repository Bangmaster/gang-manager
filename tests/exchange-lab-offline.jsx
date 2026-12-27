import React,{useEffect,useRef,useState} from 'react';
import ReactDOM from 'react-dom/client';
import TradeV4Preview from '../src/TradeV4Preview';
import {startComparison} from '../src/v4Controller.mjs';
import {parseLabTrial,labBatch,labMetrics,labVerdict,LAB_MAX_BYTES,LAB_MAX_TRIALS} from '../src/exchangeLaboratory.mjs';
import {syntheticBackup} from './exchange-lab-fixture.mjs';
/* global __FAMILY_REAL_WORKERS__, __FAMILY_CANDIDATE_SHA__, __FAMILY_PRODUCTION_SHA__ */
const sources=__FAMILY_REAL_WORKERS__,SHA=__FAMILY_CANDIDATE_SHA__,BASE=__FAMILY_PRODUCTION_SHA__;
function makeWorkerClass(which){return class {constructor(path){
 const code=path.startsWith('/algorytmWorker.js?')?sources.v1:path.startsWith('/v4/compare-worker.mjs?')?sources[which]:null;
 if(!code)throw Error('Nieobsługiwany worker offline.');
 const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));try{return new Worker(url);}finally{URL.revokeObjectURL(url);}
}};}
const CurrentWorker=makeWorkerClass('production'),CandidateWorker=makeWorkerClass('candidate');
const demo=syntheticBackup().main,fmt=n=>n.toLocaleString('pl-PL');
const labels=[['ammo','AMMO'],['circles','Kręgi'],['decks','Talie'],['sends','Wysyłki'],['receivers','Odbiorcy']];
const extra=[['ammoDecks','AMMO z talii'],['priorityCircles','Kręgi priorytetowe'],['preparedNew','Przygotowani'],['covered','Ręczne cele']];
function total(items,k){return items.reduce((s,r)=>s+r[k],0);}
function Results({result}){const {verdict,base,candidate,stored}=result;const title={parity:'Ta sama wersja',worth:'WARTO ROZWIJAĆ',tradeoff:'COŚ ZA COŚ','not-worth':'NIE WARTO',insufficient:'ZA MAŁO DANYCH'}[verdict.status];
 const cells=([k,label])=>{const a=total(base,k),b=total(candidate,k),d=b-a;return <tr key={k}><th scope="row">{label}</th><td>{fmt(a)}</td><td>{fmt(b)}</td><td className={d>0?'gain':d<0?'loss':''}>{d>0?'+':''}{fmt(d)}</td></tr>;};
 return <section className="lab-panel"><h2>Wynik porównania</h2><p>{verdict.count} prób • prognoza po wysyłkach</p><div className="lab-verdict" data-tone={verdict.status}><strong>{title}</strong><p>{verdict.reason}</p></div><p>W pilotażu oba silniki V4 mają identyczny SHA. Nie testujemy jeszcze ulepszonego algorytmu.</p><h3>Co zyskujemy i tracimy?</h3><div className="lab-table"><table><thead><tr><th>Metryka</th><th>Obecny</th><th>Test</th><th>±</th></tr></thead><tbody>{labels.map(cells)}</tbody></table></div><details><summary>Szczegóły porównania</summary><div className="lab-table"><table><thead><tr><th>Metryka</th><th>Obecny</th><th>Test</th><th>±</th></tr></thead><tbody>{extra.map(cells)}</tbody></table></div><p>Zapisane AMMO: {fmt(total(stored,'ammo'))} • nowa symulacja: {fmt(total(base,'ammo'))}</p><p>Rozbieżności metryk zapisanej bazy: {verdict.drift??'—'}. Odbiorcy to suma przydziałów z poszczególnych prób, nie unikalni gracze.</p></details></section>;
}
function App(){
 const [kind,setKind]=useState('złote'),[files,setFiles]=useState([]),[batch,setBatch]=useState(null),[notice,setNotice]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[result,setResult]=useState(null);
 const seq=useRef(0),running=useRef(null),fileInput=useRef(null);
 function stop(){seq.current++;running.current?.cancel();running.current=null;setBusy(false);}
 useEffect(()=>()=>{seq.current++;running.current?.cancel();},[]);
 function clear(){stop();setFiles([]);setBatch(null);setResult(null);setError('');setNotice('');if(fileInput.current)fileInput.current.value='';}
 async function load(e){stop();const token=seq.current,items=Array.from(e.target.files??[]);setFiles([]);setBatch(null);setResult(null);setError('');setNotice('');try{
  if(items.length>LAB_MAX_TRIALS)throw Error('Maksymalnie 30 prób.');const trials=[];for(const f of items){if(f.size>LAB_MAX_BYTES)throw Error('Plik przekracza 2 MB.');trials.push(parseLabTrial(await f.text()));}
  if(token!==seq.current)return;const b=labBatch(trials);setFiles(items.map(f=>f.name));setBatch(b);if(b.conflicts||!b.compatible||b.trials.some(t=>t.build.sourceSha!==BASE))setError('Próby nie są zgodne z przypiętą wersją, sezonem lub rodzajem wymiany. Nie można ich porównać.');
  else setNotice('Wczytano '+b.trials.length+' prób. Powtórki: '+b.duplicates+'.');
 }catch{if(token===seq.current)setError('Nieprawidłowy lub nieobsługiwany plik próby.');}}
 async function run(){if(!batch||busy||error)return;const token=++seq.current;setBusy(true);setResult(null);setNotice('Obliczanie…');const pairs=[],base=[],candidate=[],stored=[];try{
  for(const t of batch.trials){const outputs=[];for(const WorkerClass of [CurrentWorker,CandidateWorker]){if(token!==seq.current)return;const j=startComparison(t.input,{WorkerClass});running.current=j;const o=await j.promise;if(token!==seq.current)return;running.current=null;if(o.status!=='done'||!o.result)throw Error('Porównanie niekompletne.');outputs.push(o.result.rows4);}
   pairs.push({input:t.input,status:'done',baseRows:outputs[0],candidateRows:outputs[1]});base.push(labMetrics(t.input,outputs[0]));candidate.push(labMetrics(t.input,outputs[1]));stored.push(labMetrics(t.input,t.observed.v4));}
  if(token!==seq.current)return;setResult({verdict:labVerdict(batch.trials,pairs,{baseSha:BASE,candidateSha:SHA}),base,candidate,stored});setNotice('Obliczenia zakończone.');
 }catch{if(token===seq.current){setError('Nie udało się przeprowadzić kompletnego porównania. Wyczyść dane i spróbuj ponownie.');setNotice('');}}finally{if(token===seq.current)setBusy(false);}}
 return <main className="lab-main"><header><small>FAMILY • TRYB OFFLINE</small><h1>🧪 LABORATORIUM 3.0</h1><p>Sprawdź, co zyskujemy, co tracimy i czy warto.</p></header>
 <section className="lab-panel"><h2>Zapisz próbę</h2><p>Uruchom rzeczywisty generator na przykładowych danych, a następnie pobierz próbę do pliku.</p><details className="lab-generator"><summary>Generator testowy</summary><label>Rodzaj wymiany<select value={kind} onChange={e=>setKind(e.target.value)}><option value="złote">Złote</option><option value="diamentowe">Diamentowe</option></select></label><TradeV4Preview key={kind} {...demo} typWymiany={kind} activeExchange={false} signal={{engagement:{},coverage:0}} signalAt={1} labEnabled labSeasonId="synthetic-season" WorkerClass={CurrentWorker}/></details></section>
 <section className="lab-panel"><h2>Wczytaj próby</h2><p>Wybierz zapisane pliki JSON. Dane zostają na urządzeniu.</p><label htmlFor="lab-files">Pliki prób JSON</label><input id="lab-files" ref={fileInput} type="file" accept=".json,application/json" multiple disabled={busy} onChange={load}/>{files.length>0&&<p>{files.length} plików • {batch?.trials.length??0} unikalnych prób</p>}{notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="loss">{error}</p>}<div className="lab-actions"><button disabled={!batch?.trials.length||!!error||busy} onClick={run}>Porównaj próby</button>{busy&&<button onClick={()=>{stop();setNotice('Anulowano.');}}>Anuluj</button>}<button onClick={clear}>Wyczyść dane</button></div></section>
 {result&&<Results result={result}/>}<footer>Brak publikacji, sieci i zapisu do Firebase. Wersja testowa {SHA.slice(0,7)}.</footer></main>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
