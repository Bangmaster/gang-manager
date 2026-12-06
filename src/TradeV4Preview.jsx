import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {startComparison} from './v4Controller.mjs';
import './tradeV4Preview.css';
const metrics=[['AMMO łącznie','ammo'],['AMMO z talii','ammo_decks'],['AMMO z progów','ammo_thresholds'],['AMMO / wysyłkę','ammo_per_send'],['Kręgi','circles'],['Kręgi priorytetowe (≤4 braki)','priority_circles'],['Przygotowane kręgi','prepared'],['Komplety diamentowe','diamonds'],['Zamknięte talie','decks'],['Próg 80','threshold80'],['Próg 60','threshold60'],['Wysyłki','sends'],['Odbiorcy','receivers'],['Niewykorzystani możliwi dawcy','unused_donors']];
const fmt=n=>Number(n).toLocaleString('pl-PL');
export default function TradeV4Preview({talie,czlonkowie,posiadane,duplikaty,typWymiany,activeExchange}){
 const [status,setStatus]=useState('idle'),[result,setResult]=useState(null),[tab,setTab]=useState('metrics');const job=useRef(null),generation=useRef(0);
 const input=useMemo(()=>({allDecks:talie,allMembers:czlonkowie,params:{talie,czlonkowie,wszyscyCzlonkowie:czlonkowie,posiadane,duplikaty,typWymiany,tryb:'priorytet',sprawiedliwe:false,maxKartNaOsobe:0,limitKartOsoby:{},ignorujTrudne:false}}),[talie,czlonkowie,posiadane,duplikaty,typWymiany]);
 const key=useMemo(()=>JSON.stringify({input,activeExchange:activeExchange??null}),[input,activeExchange]);const current=useRef(key);
 useLayoutEffect(()=>{current.current=key;generation.current++;job.current?.cancel();job.current=null;setResult(null);setStatus('idle');return()=>{generation.current++;job.current?.cancel();job.current=null;};},[key]);
 useEffect(()=>()=>{job.current?.cancel();},[]);
 const allowed=['złote','diamentowe'].includes(typWymiany);const busy=status==='v1'||status==='v4';
 const start=()=>{if(!allowed||job.current)return;const token=++generation.current,k=key;setResult(null);setStatus('v1');const fresh=()=>token===generation.current&&current.current===k;try{const j=startComparison(JSON.parse(k).input,{onStage:s=>{if(fresh())setStatus(s);}});job.current=j;j.promise.then(out=>{if(!fresh())return;job.current=null;setStatus(out.status);setResult({...out,key:k});});}catch(e){if(fresh()){setStatus('error');setResult({key:k,error:String(e.message||e)});}}};
 const cancel=()=>{generation.current++;job.current?.cancel();job.current=null;setResult(null);setStatus('cancelled');};
 const r=result?.key===key?result.result:null;const eligible=new Set(r?.eligible||[]);
 const changed=r?czlonkowie.filter(p=>r.v1.received[String(p.id)]!==r.v4.received[String(p.id)]):[];
 const slot=x=>JSON.stringify([x.doId,x.taliaId,x.karta]);const full=x=>JSON.stringify([x.odId,x.doId,x.taliaId,x.karta]);
 const oldSlots=new Map(r?.rows1.map(x=>[slot(x),x])||[]),newSlots=new Map(r?.rows4.map(x=>[slot(x),x])||[]),newFull=new Set(r?.rows4.map(full)||[]);
 return <section className="fgm-v4"><h2>🛡️ FAMILY V4 <small>LAB • tylko porównanie</small></h2><p>V1 bez sprawiedliwości kontra V4. Wszystkie talie i członkowie, jedna wysyłka na dawcę. Nie publikuje ani nie zmienia danych.</p>
 {activeExchange&&<p className="fgm-v4-warning">Trwa aktywna rozpiska. Wyniki są wyłącznie symulacją, nie zastępują jej.</p>}
 {!allowed&&<p className="fgm-v4-warning">Event nie jest obsługiwany w tej wersji V4. Wybierz złoto lub diamenty.</p>}
 <p>Zaangażowanie i historia okazji: neutralne / brak wiarygodnych danych. Specjalne tryby i indywidualne limity nie są dostępne w tym podglądzie.</p>
 <div className="fgm-v4-actions"><button onClick={start} disabled={!allowed||busy}>Porównaj V1 i V4</button>{busy&&<button onClick={cancel}>Anuluj</button>}</div>
 <p role="status" aria-live="polite">{{idle:'Gotowy',v1:'Obliczam V1 w osobnym workerze…',v4:'Optymalizuję V4…',done:'Obliczenia zakończone',cancelled:'Anulowano',timeout:'Przekroczono limit czasu',error:'Błąd obliczeń'}[status]}</p>
 {result?.error&&<p className="fgm-v4-warning">{result.error}</p>}
 {r&&<><p>{result.status==='done'?'Najlepszy znaleziony wynik, bez gwarancji optimum.':'Wynik częściowy, ostatnia poprawna rozpiska.'} V1: {(result.baselineMs/1000).toFixed(2)} s • Całość: {(result.wallMs/1000).toFixed(2)} s.</p>
 {r.v4.ammo<r.v1.ammo&&<p className="fgm-v4-warning">V4 traci {fmt(r.v1.ammo-r.v4.ammo)} AMMO względem V1. Oceń zysk strategiczny.</p>}
 <nav className="fgm-v4-actions" aria-label="Porównanie">{[['metrics','Wyniki'],['players','Gracze'],['changes','Zmiany'],['plans','Rozpiski']].map(([id,label])=><button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}</nav>
 {tab==='metrics'&&<div className="fgm-v4-scroll"><table><thead><tr><th>Metryka</th><th>V1</th><th>V4</th><th>Δ</th></tr></thead><tbody>{metrics.map(([label,k])=><tr key={k}><th scope="row">{label}</th><td>{fmt(r.v1[k])}</td><td>{fmt(r.v4[k])}</td><td>{r.v4[k]>r.v1[k]?'+':''}{fmt(Math.round((r.v4[k]-r.v1[k])*100)/100)}</td></tr>)}</tbody></table></div>}
 {tab==='players'&&<><p>Zmiana liczby kart u {changed.length} członków. „Możliwy odbiorca” oznacza co najmniej jedną legalną kartę, nie gwarancję przydziału.</p><div className="fgm-v4-scroll"><table><thead><tr><th>Gracz</th><th>V1</th><th>V4</th><th>Możliwość</th></tr></thead><tbody>{czlonkowie.map(p=><tr key={p.id}><th scope="row">{p.nazwa}</th><td>{r.v1.received[String(p.id)]}</td><td>{r.v4.received[String(p.id)]}</td><td>{eligible.has(String(p.id))?'Tak':'Nie'}</td></tr>)}</tbody></table></div></>}
 {tab==='changes'&&<><h3>Nowe przydziały lub zmienieni dawcy</h3>{r.rows4.filter(x=>!r.rows1.some(y=>full(y)===full(x))).map(x=><p key={full(x)}>{x.od} → {x.do}: {x.karta} ({x.talia}) — {oldSlots.has(slot(x))?'zmiana dawcy':'nowy przydział'}</p>)}<h3>Usunięte przydziały</h3>{r.rows1.filter(x=>!newFull.has(full(x))&&!newSlots.has(slot(x))).map(x=><p key={full(x)}>{x.od} → {x.do}: {x.karta} ({x.talia})</p>)}</>}
 {tab==='plans'&&<div className="fgm-v4-plans">{[['V1',r.rows1],['V4',r.rows4]].map(([label,rows])=><div key={label}><h3>{label}</h3>{rows.map(x=><p key={full(x)}>{x.od} → {x.do}: {x.karta} ({x.talia})</p>)}</div>)}</div>}</>}
 </section>;
}
