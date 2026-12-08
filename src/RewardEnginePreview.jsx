import React,{useEffect,useRef,useState} from 'react';
import {rewardDemo,parseRewardFile,rewardInput,MAX_REWARD_FILE} from './rewardPreviewData.mjs';
import {startRewardPreview} from './rewardPreviewController.mjs';
import DecisionExplainer from './DecisionExplainer';
const fmt=n=>Number(n).toLocaleString('pl-PL');
const metrics=[['Zamknięte kręgi','circles'],['AMMO z talii','ammo'],['Nowe diamenty (80/135)','diamond_rewards'],['Próg 80','threshold80'],['Zamknięte talie','decks'],['Przygotowane talie','prepared_decks'],['Wysyłki','sends'],['Odbiorcy','receivers']];
const options=[['V1','v1','rows1'],['Stary V4','old','rowsOld'],['REWARD 2.0','next','rowsNext']];
export default function RewardEnginePreview(){
 const [sources,setSources]=useState(()=>[rewardDemo()]),[index,setIndex]=useState(0),[kind,setKind]=useState('złote'),[stage,setStage]=useState('idle'),[result,setResult]=useState(null),[error,setError]=useState(''),[plan,setPlan]=useState('next');
 const seq=useRef(0),job=useRef(null);
 const busy=['reading','v1','v4','reward'].includes(stage);
 function invalidate(){seq.current++;job.current?.cancel();job.current=null;setResult(null);setError('');setStage('idle');}
 useEffect(()=>()=>{seq.current++;job.current?.cancel();},[]);
 async function load(e){
  const f=e.target.files?.[0];e.target.value='';if(!f)return;
  invalidate();const token=seq.current;setSources([]);setIndex(0);setStage('reading');
  try{if(f.size>MAX_REWARD_FILE)throw Error('Plik przekracza 20 MB.');const data=parseRewardFile(await f.text());if(token!==seq.current)return;setSources(data);setStage('idle');}
  catch(err){if(token===seq.current){setError(err.message||'Błąd pliku');setStage('error');}}
 }
 function start(){
  if(!sources[index]||busy||job.current)return;
  invalidate();const token=seq.current;
  try{
   const input=rewardInput(sources[index].collection,kind);setStage('v1');
   const j=startRewardPreview(input,{onStage:s=>{if(token===seq.current)setStage(s);}});job.current=j;
   j.promise.then(out=>{if(token!==seq.current)return;job.current=null;setStage(out.status);setError(out.error||'');setResult(out.status==='done'?out.result:null);setPlan('next');});
  }catch(e){setError(e.message);setStage('error');}
 }
 const active=options.find(x=>x[1]===plan);
 return <section className="sr-panel reward-preview" aria-label="REWARD ENGINE LIVE PREVIEW">
 <h2>REWARD ENGINE 2.0</h2><p className="sr-gold">LIVE PREVIEW · KRĘGI FIRST</p>
 <p>Trzy rzeczywiście wyliczone rozpiski, oceniane według wspólnego modelu. Najpierw pełne kręgi, potem AMMO z talii i próg 80. Niekompletny krąg bez specjalnej premii.</p>
 <p>Plik pozostaje w pamięci tego urządzenia. Brak Firebase, publikacji, zapisu i historii priorytetów. Symulacja nie potwierdza odbioru kart ani optimum.</p>
 <label htmlFor="reward-file">Wczytaj backup lub TIME MACHINE JSON</label><input id="reward-file" type="file" accept=".json,application/json" onChange={load}/>
 <button className="reward-alt" onClick={()=>{invalidate();setSources([rewardDemo()]);setIndex(0);}}>Wróć do danych demo</button>
 <label htmlFor="reward-source">Stan kolekcji</label><select id="reward-source" disabled={!sources.length} value={index} onChange={e=>{invalidate();setIndex(Number(e.target.value));}}>{sources.map((s,i)=><option key={i} value={i}>{s.label}</option>)}</select>
 {sources[index]&&<p>{sources[index].collection.czlonkowie.length} członków · 15 talii · stan kopii, nie aktualny stan gry</p>}
 <label htmlFor="reward-kind">Rodzaj wymiany</label><select id="reward-kind" value={kind} onChange={e=>{invalidate();setKind(e.target.value);}}><option value="złote">Złote</option><option value="diamentowe">Diamentowe</option></select>
 <button onClick={start} disabled={busy||!sources[index]}>Porównaj trzy algorytmy</button>
 {busy&&<button className="reward-alt" onClick={()=>{invalidate();setStage('cancelled');}}>Anuluj porównanie</button>}
 <p aria-live="polite" data-testid="reward-status">{{idle:'Gotowy do porównania',reading:'Wczytuję plik…',v1:'Obliczam V1…',v4:'Obliczam dotychczasowy V4…',reward:'Optymalizuję REWARD 2.0…',done:'Porównanie zakończone',cancelled:'Porównanie anulowane',timeout:'Przekroczono limit czasu',error:'Porównanie niedostępne'}[stage]}</p>
 {error&&<p role="alert" className="sr-red">{error}</p>}
 {result&&<div data-testid="reward-result">
 <div className="reward-kpis">{options.map(([label,k])=><article key={k}><h3>{label}</h3><strong>{fmt(result[k].circles)} kręgi</strong><span>{fmt(result[k].ammo)} AMMO</span><span>{fmt(result[k].diamond_rewards)} 💎</span></article>)}</div>
 <p>REWARD 2.0 względem starego V4: {result.next.circles-result.old.circles>=0?'+':''}{result.next.circles-result.old.circles} kręgów · {result.next.ammo-result.old.ammo>=0?'+':''}{fmt(result.next.ammo-result.old.ammo)} AMMO.</p>
 {result.next.ammo<result.old.ammo&&<p className="sr-gold">Niższa nagroda AMMO w zamian za więcej pełnych kręgów.</p>}
 <small>Wartości progów AMMO wyłączone we wszystkich kolumnach. Diamenty za 80/135 według obserwacji właściciela, nie gwarancja nagrody. Nowy wariant wykorzystuje starsze rozpiski jako kandydatów; czas obliczeń nie jest porównaniem wydajności.</small>
 <table className="reward-table"><thead><tr><th>Metryka</th><th>V1</th><th>V4</th><th>2.0</th></tr></thead><tbody>{metrics.map(([label,k])=><tr key={k}><th scope="row">{label}</th>{options.map(([,id])=><td key={id}>{fmt(result[id][k])}</td>)}</tr>)}</tbody></table>
 {result.donorUtilization&&<p>Wykorzystanie dawców: {result.next.sends}/{result.donorUtilization.maximum} legalnie możliwych wysyłek. Kontrola końcowa: +{result.donorUtilization.added}. {result.next.sends<result.donorUtilization.maximum?'Pozostałe przydziały nie zostały znalezione bez pogorszenia ważniejszych celów w ograniczonym wyszukiwaniu.':''}</p>}
 <DecisionExplainer data={result.explanation} error={result.explanationError}/>
 <label htmlFor="reward-plan">Podgląd rozpiski</label><select id="reward-plan" value={plan} onChange={e=>setPlan(e.target.value)}>{options.map(([label,id])=><option key={id} value={id}>{label}</option>)}</select>
 <ol className="reward-rows">{result[active[2]].map((r,i)=><li key={i}><strong>{r.od} → {r.do}</strong><small>{r.talia} · {r.karta}</small></li>)}</ol>
 {!result[active[2]].length&&<p>Brak legalnych wysyłek w tej rozpisce.</p>}
 </div>}
 </section>;
}
