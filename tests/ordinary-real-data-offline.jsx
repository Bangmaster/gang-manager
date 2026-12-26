import React,{useEffect,useRef,useState} from 'react';
import ReactDOM from 'react-dom/client';
import ExchangeSummary from '../src/ExchangeSummary';
import {MAX_BYTES,loadBackup,inputFor,commonReport,differences,validateTradeoff} from './ordinary-real-data-core.mjs';
import {syntheticBackup} from './ordinary-real-data-fixture.mjs';
/* global __FAMILY_REAL_WORKERS__, __FAMILY_CANDIDATE_SHA__, __FAMILY_PRODUCTION_SHA__ */
const sources=__FAMILY_REAL_WORKERS__,versions=['V1','Produkcja V4','Kandydat V4'];
const fmt=x=>Number(x).toLocaleString('pl-PL');
function job(source,message,isDone,timeout,active){
 const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 let w,timer,settled=false,resolve,reject;
 const promise=new Promise((a,b)=>{resolve=a;reject=b;});
 const end=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);if(w)w.terminate();active.delete(cancel);if(error)reject(Error(error));else resolve(result);};
 const cancel=()=>end('Anulowano.');
 try{w=new Worker(url);active.add(cancel);w.onmessage=({data})=>{if(data?.id!==message.id)return;if(data?.ok===false||data?.type==='error')end(data.error||'Błąd workera.');else if(isDone(data))end(null,data);};w.onerror=()=>end('Błąd workera.');w.onmessageerror=()=>end('Nieprawidłowa odpowiedź.');timer=setTimeout(()=>end('Przekroczono limit czasu.'),timeout);w.postMessage(message);}catch(e){end(e.message);}finally{URL.revokeObjectURL(url);}
 return promise;
}
async function run(input,active,isCurrent){
 const legacy=await job(sources.v1,{id:'v1',wersja:'v1',parametry:input.params},x=>x.ok===true,45000,active);
 if(!isCurrent())throw Error('Anulowano.');
 const v1=commonReport(input,legacy.wynik.planoweWymiany),out=[{report:v1}];
 for(const kind of ['production','candidate']){
  if(!isCurrent())throw Error('Anulowano.');
  try{const x=await job(sources[kind],{id:kind,input,legacy:legacy.wynik,budgetMs:2200},d=>d.type==='done',15000,active);if(JSON.stringify(commonReport(input,x.result.rows1).slots)!==JSON.stringify(v1.slots))throw Error('Niezgodna baza V1.');const report=commonReport(input,x.result.rows4);out.push({report,...(kind==='candidate'?{tradeoff:validateTradeoff(x.result.smartAmmoTradeoff,report)}:{})});}catch(e){out.push({error:e.message});}
 }
 return out;
}
function Results({results}){
 const reports=results.map(x=>x.report),[v1,prod,cand]=reports,d=prod&&cand?differences(prod,cand):null,t=results[2]?.tradeoff;
 const tiers=[...new Set(reports.filter(Boolean).flatMap(r=>r.tiers.map(t=>t.reward)))].sort((a,b)=>b-a);
 const metrics=[['AMMO razem',r=>r.ammo],['AMMO talie',r=>r.ammo_decks],['AMMO progi',r=>r.ammo_thresholds],['Kręgi',r=>r.circles],['Przygot. 5/6→≤4',r=>r.preparedNew],['Talie',r=>r.decks],['Wysyłki',r=>r.sends],['Odbiorcy',r=>r.receivers],['Maks. kart',r=>r.max],['Koncentracja',r=>r.concentration],...tiers.map(t=>[fmt(t)+' AMMO',r=>r.tiers.find(x=>x.reward===t)?.count??0])];
 return <section className="rd-panel"><h2>Wyniki porównania</h2>{results.map((r,i)=><p key={i} className={r.report?'rd-ok':'rd-error'}>{versions[i]}: {r.report?'plan legalny wg wspólnego walidatora':r.error}</p>)}
 <table className="rd-table"><thead><tr><th>Metryka</th><th>V1</th><th>Prod.</th><th>Kand.</th></tr></thead><tbody>{metrics.map(([label,fn])=><tr key={label}><th>{label}</th>{reports.map((r,i)=><td key={i}>{r?fmt(fn(r)):'—'}</td>)}</tr>)}</tbody></table>
 {d&&<section className="rd-result" aria-label="Różnica kandydata"><strong>{d.same?'Identyczne przydziały V4':'Różne przydziały V4'}</strong><p>Δ AMMO: {fmt(d.ammo)} · talie AMMO: {fmt(d.deckAmmo)} · kręgi: {d.circles} · przygotowania: {d.prepared} · wysyłki: {d.sends} · odbiorcy: {d.receivers}</p><p className={d.losses.length?'rd-note':'rd-ok'}>{d.losses.length?'Mniej domknięć na poziomie lub powyżej: '+d.losses.map(fmt).join(', ')+'. Oceń łączny zysk AMMO — nie musi to być błąd.':'Bez spadku skumulowanej liczby domknięć według nagród.'}</p><p>Heurystyka z ograniczeniem czasu — różnice nie dowodzą globalnego optimum.</p></section>}
 {t&&<section className="rd-result" aria-label="Kompromis SMART AMMO 1.1"><h2>Kompromis SMART AMMO 1.1</h2><p>Względem bazowego BALANCED wewnątrz kandydata (nie osobnego wyniku produkcji).</p><p><strong>AMMO: {fmt(t.baseAmmo)} → {fmt(cand.ammo)}</strong> · talie: {fmt(t.baseDeckAmmo)} → {fmt(cand.ammo_decks)}</p><p><strong>Odbiorcy: {t.baseReceivers} → {cand.receivers}</strong> · dopuszczalny spadek: {t.receiverLossLimit}</p><p>Przyrost AMMO: {fmt(t.ammoGain)} · z talii: {fmt(t.deckAmmoGain)}. Koszt jednego pominiętego odbiorcy: {fmt(t.ammoPerLostReceiver)} AMMO.</p><details><summary>Znalezione warianty</summary><table className="rd-table"><thead><tr><th>Ubytek odb.</th><th>Odbiorcy</th><th>AMMO</th><th>Z talii</th></tr></thead><tbody>{t.variants.map(v=><tr key={v.lost}><th>{v.lost}</th><td>{v.receivers}</td><td>{fmt(v.ammo)}</td><td>{fmt(v.deckAmmo)}</td></tr>)}</tbody></table><p>Pokazano tylko znalezione dopuszczalne warianty, nie wszystkie możliwe.</p></details></section>}
 {reports.map((r,i)=>r&&<details key={i}><summary>Rozpiska — {versions[i]}</summary><ExchangeSummary report={r.summary} label={versions[i]}/></details>)}</section>;
}
function App(){
 const [loaded,setLoaded]=useState(null),[kind,setKind]=useState('złote'),[error,setError]=useState(''),[busy,setBusy]=useState(false),[results,setResults]=useState(null),[source,setSource]=useState(''),[excludedD,setExcludedD]=useState([]),[excludedR,setExcludedR]=useState([]),[targets,setTargets]=useState({});
 const seq=useRef(0),jobs=useRef(new Set()),file=useRef(null);
 const cancel=()=>{seq.current++;for(const f of [...jobs.current])f();jobs.current.clear();setBusy(false);};
 useEffect(()=>()=>{seq.current++;for(const f of [...jobs.current])f();},[]);
 const clear=()=>{cancel();setLoaded(null);setResults(null);setError('');setSource('');setExcludedD([]);setExcludedR([]);setTargets({});if(file.current)file.current.value='';};
 const load=(raw,label)=>{try{setLoaded(loadBackup(raw));setSource(label);}catch(e){setError(e.message);}};
 const selectFile=async e=>{const f=e.target.files?.[0];clear();if(!f)return;const token=seq.current;try{if(f.size>MAX_BYTES)throw Error('Backup przekracza 20 MB.');const raw=JSON.parse(await f.text());if(token===seq.current)load(raw,'Backup lokalny');}catch(x){if(token===seq.current)setError(x instanceof SyntaxError?'Nieprawidłowy JSON.':x.message);}};
 const change=(fn)=>{cancel();setResults(null);setError('');fn();};
 const toggle=(list,p)=>list.includes(p)?list.filter(x=>x!==p):[...list,p];
 const start=async()=>{if(!loaded||busy)return;const token=++seq.current;setBusy(true);setError('');setResults(null);try{const input=inputFor(loaded,kind,{excludedD,excludedR,targets});const r=await run(input,jobs.current,()=>seq.current===token);if(seq.current===token)setResults(r);}catch(e){if(seq.current===token)setError(e.message);}finally{if(seq.current===token)setBusy(false);}};
 return <main className="rd-main"><header><h1>🛡 FAMILY SMART AMMO 1.1</h1><p>REAL DATA TESTER · zwykłe wymiany</p><small>Produkcja: {__FAMILY_PRODUCTION_SHA__}<br/>Kandydat: {__FAMILY_CANDIDATE_SHA__}</small></header>
 <section className="rd-panel"><h2>Dane testowe</h2><p>NEUTRAL — historia i zaangażowanie wyłączone. Brak zapisu, połączenia z Firebase i publikacji.</p><div className="rd-actions"><button disabled={busy} onClick={()=>{clear();load(syntheticBackup(),'Próbka syntetyczna');}}>Użyj próbki syntetycznej</button><button onClick={clear}>Wyczyść dane</button></div><label>Import backupu JSON<input ref={file} type="file" accept=".json,application/json" onChange={selectFile}/></label>
 {loaded&&<p role="status">{source} · {loaded.data.czlonkowie.length} graczy · 15 talii × 9 kart.</p>}
 {loaded?.unknown>0&&<p className="rd-error">Brak {loaded.unknown} nagród K6+ — porównanie zablokowane.</p>}
 {loaded?.active&&<p>Backup zawiera aktywną wymianę — symulacja nie zastąpi rozpiski.</p>}
 <label>Rodzaj wymiany<select value={kind} onChange={e=>change(()=>setKind(e.target.value))}><option value="złote">Złote</option><option value="diamentowe">Diamentowe</option></select></label>
 {loaded&&<details><summary>Filtry i ręczne przydziały</summary>{loaded.data.czlonkowie.map(p=>{const id=String(p.id);return <div className="rd-player" key={id}><b>{p.nazwa}</b><label><input type="checkbox" checked={!excludedD.includes(id)} onChange={()=>change(()=>setExcludedD(toggle(excludedD,id)))}/> Dawca</label><label><input type="checkbox" checked={!excludedR.includes(id)} onChange={()=>change(()=>{setExcludedR(toggle(excludedR,id));setTargets(old=>{const n={...old};delete n[id];return n;});})}/> Odbiorca</label><label>Limit<select disabled={excludedR.includes(id)} value={Object.hasOwn(targets,id)?targets[id]:'auto'} onChange={e=>{const v=e.target.value;change(()=>setTargets(old=>{const n={...old};if(v==='auto')delete n[id];else Object.defineProperty(n,id,{value:Number(v),enumerable:true,configurable:true,writable:true});return n;}));}}><option value="auto">Auto</option>{Array.from({length:21},(_,i)=><option key={i} value={i}>{i}</option>)}</select></label></div>;})}</details>}
 <button className="rd-primary" disabled={!loaded||busy||loaded.unknown>0} onClick={start}>Porównaj V1 / V4 / kandydat</button>{busy&&<><p role="status">Obliczanie…</p><button onClick={cancel}>Anuluj</button></>}{error&&<p role="alert" className="rd-error">{error}</p>}</section>{results&&<Results results={results}/>}</main>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
