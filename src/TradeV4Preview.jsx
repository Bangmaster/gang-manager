import React,{useCallback,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {startComparison} from './v4Controller.mjs';
import './tradeV4Preview.css';
import TradeV4Analysis from './TradeV4Analysis';
import OrdinaryFairTable from './OrdinaryFairTable';
import {ordinaryFairHistory} from './ordinaryFairHistory.mjs';
import OrdinaryDonorCheck from './OrdinaryDonorCheck';
import {ordinaryNonSenders} from './ordinaryDonorCheck.mjs';
import ExchangeSummary from './ExchangeSummary';
import {ordinaryReport} from './exchangeSummary.mjs';
import {analyticsPlan,analyticsComparison,analyticsDiagnostics} from './exchangeIntelligenceCapture.mjs';
import {unknownRewards} from './circleRewards.mjs';
import {StrategyPicker,PlayerDirectives,RequestedCards,strategyNames} from './TradeStrategySettings';
import {comparisonInput,snapshotKey,publicationPayload} from './v4Safety.mjs';
import {canExportLab,createLabTrial,downloadLabTrial} from './exchangeLaboratory.mjs';
const metrics=[['AMMO łącznie','ammo'],['AMMO z talii','ammo_decks'],['AMMO z progów','ammo_thresholds'],['AMMO / wysyłkę','ammo_per_send'],['Kręgi','circles'],['Kręgi priorytetowe (≤4 braki)','priority_circles'],['Przygotowane kręgi','prepared'],['Komplety diamentowe','diamonds'],['Zamknięte talie','decks'],['Próg 80','threshold80'],['Próg 60','threshold60'],['Wysyłki','sends'],['Odbiorcy','receivers'],['Niewykorzystani możliwi dawcy','unused_donors']];
const fmt=n=>Math.round(Number(n)).toLocaleString('pl-PL');
const deltaClass=(k,n)=>n===0?'':(k==='unused_donors'?-n:n)>0?'fgm-v4-up':'fgm-v4-down';
export default function TradeV4Preview({talie,czlonkowie,posiadane,duplikaty,typWymiany,activeExchange,signal,signalAt,onPublish,WorkerClass,labEnabled=false,labSeasonId=null,fairHistory,fairAdmin=false}){
 const [status,setStatus]=useState('idle'),[result,setResult]=useState(null),[tab,setTab]=useState('metrics');const job=useRef(null),generation=useRef(0),publishLock=useRef(false);const [choice,setChoice]=useState(''),[notice,setNotice]=useState(''),[publishing,setPublishing]=useState(false);
 const scope=JSON.stringify([typWymiany,czlonkowie.map(p=>String(p.id)).sort()]),[directives,setDirectives]=useState(null);
 const currentDirectives=directives?.scope===scope?directives:{scope,strategy:'balanced',receivers:[],donors:[],targets:{}};
 const edit=(patch)=>setDirectives(old=>({...((old?.scope===scope)?old:currentDirectives),...patch}));
 const toggle=(list,id)=>list.includes(id)?list.filter(x=>x!==id):[...list,id];
 const editReceiver=id=>{const receivers=toggle(currentDirectives.receivers,id),targets={...currentDirectives.targets};if(receivers.includes(id))delete targets[id];edit({receivers,targets});};
 const editTarget=(id,n)=>{const targets={...currentDirectives.targets};if(n==='auto')delete targets[id];else Object.defineProperty(targets,id,{value:Number(n),enumerable:true,configurable:true,writable:true});edit({targets});};
 const settings={strategy:currentDirectives.strategy,receiverIds:czlonkowie.map(p=>String(p.id)).filter(id=>!currentDirectives.receivers.includes(id)),donorIds:czlonkowie.map(p=>String(p.id)).filter(id=>!currentDirectives.donors.includes(id)),requestedCounts:currentDirectives.targets};
 const settingsKey=JSON.stringify(settings);
 const source=useMemo(()=>({talie,czlonkowie,posiadane,duplikaty,aktywnaWymiana:activeExchange}),[talie,czlonkowie,posiadane,duplikaty,activeExchange]);
 const prepared=useMemo(()=>{try{return {input:comparisonInput(source,typWymiany,signal,JSON.parse(settingsKey)),expected:snapshotKey(source)};}catch(e){return {error:e.message};}},[source,typWymiany,signal,settingsKey]);
 const key=useMemo(()=>JSON.stringify({input:prepared.input??null,expected:prepared.expected??null,activeExchange:!!activeExchange,signalAt:signalAt??null}),[prepared,activeExchange,signalAt]);const current=useRef(key);const [labNotice,setLabNotice]=useState('');
 const invalidate=useCallback(()=>{generation.current++;const running=job.current;job.current=null;running?.cancel();},[]);
 useLayoutEffect(()=>{current.current=key;invalidate();setResult(null);setStatus('idle');setChoice('');setNotice('');setLabNotice('');return invalidate;},[key,invalidate]);
 const missingRewards=prepared.input?unknownRewards(prepared.input.allDecks,prepared.input.allMembers,prepared.input.params.posiadane):[];const allowed=!!prepared.input;const busy=status==='v1'||status==='v4';
 const fair=useMemo(()=>ordinaryFairHistory({history:fairHistory?.history,ready:fairHistory?.ready===true,season:fairHistory?.season,members:czlonkowie,kind:typWymiany,activeId:activeExchange?.idRozpiski,walki:fairHistory?.walki}),[fairHistory,czlonkowie,typWymiany,activeExchange]);
 const nonSenders=useMemo(()=>fairAdmin&&prepared.input?ordinaryNonSenders({input:prepared.input,kind:typWymiany}):[],[fairAdmin,prepared,typWymiany]);
 const start=()=>{if(!allowed||job.current||publishLock.current)return;const token=++generation.current,k=key,capturedAt=Date.now(),seasonId=labSeasonId;setResult(null);setChoice('');setNotice('');setLabNotice('');setStatus('v1');const fresh=()=>token===generation.current&&current.current===k;try{const j=startComparison(JSON.parse(k).input,{WorkerClass,onStage:s=>{if(fresh())setStatus(s);}});job.current=j;j.promise.then(out=>{if(!fresh())return;job.current=null;setStatus(out.status);setResult({...out,key:k,labCapturedAt:capturedAt,labSeasonId:seasonId});});}catch(e){if(fresh()){setStatus('error');setResult({key:k,error:String(e.message||e)});}}};
 const cancel=()=>{generation.current++;job.current?.cancel();job.current=null;setResult(null);setStatus('cancelled');};
 const r=result?.key===key?result.result:null;const eligible=new Set(r?.eligible||[]);
 const changed=r?czlonkowie.filter(p=>r.v1.received[String(p.id)]!==r.v4.received[String(p.id)]):[];
 const slot=x=>JSON.stringify([x.doId,x.taliaId,x.karta]);const full=x=>JSON.stringify([x.odId,x.doId,x.taliaId,x.karta]);
 const oldSlots=new Map(r?.rows1.map(x=>[slot(x),x])||[]),newSlots=new Map(r?.rows4.map(x=>[slot(x),x])||[]),newFull=new Set(r?.rows4.map(full)||[]);
 const v1Allowed=!r||r.v1Fulfilled===undefined||r.v1Fulfilled>=r.v4Fulfilled;
 const rows=choice==='v1'?r?.rows1:choice==='v4'?r?.rows4:null;
 const summary=useMemo(()=>{if(!r)return null;try{return {v1:ordinaryReport(prepared.input,r.rows1),v4:ordinaryReport(prepared.input,r.rows4)};}catch(e){return {error:e.message};}},[r,prepared.input]);
 const canSaveLab=canExportLab({enabled:labEnabled,seasonId:labSeasonId,result,key,status,strategy:currentDirectives.strategy,missingRewards:missingRewards.length,publishing});
 const saveLab=()=>{if(!canSaveLab||result?.key!==current.current||publishLock.current)return;try{const trial=createLabTrial({input:JSON.parse(result.key).input,result,capturedAt:result.labCapturedAt,seasonId:result.labSeasonId,buildId:process.env.REACT_APP_BUILD_ID,sourceSha:process.env.REACT_APP_LAB_SOURCE_SHA});downloadLabTrial(trial);setLabNotice('Rozpoczęto pobieranie pliku. Zachowaj go lokalnie.');}catch{setLabNotice('Nie udało się przygotować próby. Przelicz porównanie.');}};
 const publish=async()=>{if((choice==='v1'&&!v1Allowed)||missingRewards.length||publishLock.current||!onPublish||!rows?.length||status!=='done'||activeExchange||result?.key!==current.current)return;
  try{publicationPayload({data:source,expected:prepared.expected,kind:typWymiany,rows,algorithm:choice,policy:prepared.input.policy});}catch(e){setNotice(e.message);return;}
  if(!window.confirm('Opublikować '+choice.toUpperCase()+'? '+rows.length+' wysyłek dla gangu.'))return;
  publishLock.current=true;setPublishing(true);setNotice('');try{const message=await onPublish({expected:prepared.expected,kind:typWymiany,rows,algorithm:choice,policy:prepared.input.policy,signal:signal??null,signalAt:signalAt??null},{algorithm:choice,plan:analyticsPlan(summary?.[choice],typWymiany),comparison:analyticsComparison(summary?.v1,summary?.v4,typWymiany),details:analyticsDiagnostics(summary?.v1,summary?.v4,choice,typWymiany,prepared.input?.policy?.requestedCounts)});setNotice(message||'Zapisano.');}catch(e){setNotice(e.message||'Nie udało się zapisać.');}finally{publishLock.current=false;setPublishing(false);}
 };
 return <section className="fgm-v4"><h2>🛡️ FAMILY V4.2 <small>{currentDirectives.strategy==='balanced'?'SMART AMMO 1.1':'STRATEGY EDITION'}</small></h2><p>V1 priorytetowy kontra wybrana strategia V4. Jedna wysyłka na dawcę. {onPublish?"Wybierz rozpiskę po porównaniu.":"Nie publikuje ani nie zmienia danych."}</p>
 {activeExchange&&<p className="fgm-v4-warning">Trwa aktywna rozpiska. Wyniki są wyłącznie symulacją, nie zastępują jej.</p>}
 {missingRewards.length>0&&<details className="fgm-v4-warning" open><summary>Brak nagród K6+ — porównanie niepełne</summary><p>AMMO zawiera tylko znane nagrody talii i progi według dotychczasowego modelu. Nieznane nagrody nie są szacowane na podstawie K5. Rekomendacja i publikacja zablokowane.</p><ul>{missingRewards.map((x,i)=><li key={i}>{x.player} • K{x.run} • {x.deck}</li>)}</ul></details>}
 {allowed&&prepared.input.allMembers.some(p=>p.krag>5)&&<p>Progi kart K6+ liczone według dotychczasowego modelu — wymagają potwierdzenia w grze.</p>}
 {!allowed&&<p className="fgm-v4-warning">{prepared.error||"Wybierz złoto lub diamenty."}</p>}
 <p>Zaangażowanie: {signal?.coverage>0?"częściowe dane WALKI/LVL • pokrycie "+Math.round(signal.coverage*100)+"%":"neutralne / brak wiarygodnych danych"}. Historia nie wpływa na przydział.</p>
 <StrategyPicker strategy={currentDirectives.strategy} onStrategy={strategy=>edit({strategy})} disabled={publishing}/>
 <details><summary>Filtry wymiany ({settings.receiverIds.length} odbiorców / {settings.donorIds.length} nadawców)</summary><PlayerDirectives members={czlonkowie} excludedReceivers={currentDirectives.receivers} excludedDonors={currentDirectives.donors} targets={currentDirectives.targets} onReceiver={editReceiver} onDonor={id=>edit({donors:toggle(currentDirectives.donors,id)})} onTarget={editTarget} disabled={publishing}/><button disabled={publishing} onClick={()=>edit({receivers:[],donors:[],targets:{}})}>Wyczyść filtry</button></details>
 <div className="fgm-v4-actions"><button onClick={start} disabled={!allowed||busy||publishing}>Porównaj V1 i V4</button>{busy&&<button onClick={cancel}>Anuluj</button>}</div>
 <p role="status" aria-live="polite">{{idle:'Gotowy',v1:'Obliczam V1 w osobnym workerze…',v4:'Optymalizuję V4…',done:'Obliczenia zakończone',cancelled:'Anulowano',timeout:'Przekroczono limit czasu',error:'Błąd obliczeń'}[status]}</p>
 {result?.error&&<p className="fgm-v4-warning">{result.error}</p>}
 {fairAdmin&&allowed&&<OrdinaryDonorCheck players={nonSenders} kind={typWymiany} excluded={currentDirectives.receivers} onToggle={editReceiver} disabled={publishing}/>}
 {fairAdmin&&allowed&&currentDirectives.strategy==='balanced'&&<OrdinaryFairTable input={prepared.input} kind={typWymiany} history={fair} nonSenders={nonSenders} rows={r?(choice==='v1'?r.rows1:r.rows4):null}/>}
 {r&&<><p>Strategia: {strategyNames[r.strategy??currentDirectives.strategy]}</p><RequestedCards members={czlonkowie} targets={currentDirectives.targets} received={choice==='v1'?r.v1.received:r.v4.received}/><p>{result.status==='done'?'Najlepszy znaleziony wynik, bez gwarancji optimum.':'Wynik częściowy, ostatnia poprawna rozpiska.'} V1: {(result.baselineMs/1000).toFixed(2)} s • Całość: {(result.wallMs/1000).toFixed(2)} s.</p>
 {r.v4.ammo<r.v1.ammo&&<p className="fgm-v4-warning">V4 traci {fmt(r.v1.ammo-r.v4.ammo)} AMMO względem V1. Oceń zysk strategiczny.</p>}
 {r.smartAmmoTradeoff&&<p>SMART AMMO: {fmt(r.smartAmmoTradeoff.baseAmmo)} → {fmt(r.v4.ammo)} AMMO • odbiorcy {r.smartAmmoTradeoff.baseReceivers} → {r.v4.receivers} (względem bazowego BALANCED).</p>}
 {r.smartAmmo&&<p>Przygotowani do kręgu (5–6 braków → maks. 4): V1 {r.smartAmmo.v1.prepared} • V4 {r.smartAmmo.v4.prepared}.</p>}
 <nav className="fgm-v4-actions" aria-label="Porównanie">{[['metrics','Wyniki'],['players','Gracze'],['changes','Zmiany'],['plans','Rozpiski']].map(([id,label])=><button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}</nav>
 <TradeV4Analysis key={result.key} input={prepared.input} result={r} WorkerClass={WorkerClass} incompleteRewards={missingRewards.length>0} hidden={tab!=='metrics'}/>
 {tab==='metrics'&&<div className="fgm-v4-scroll"><table><thead><tr><th>Metryka</th><th>V1</th><th>V4</th><th>Δ</th></tr></thead><tbody>{metrics.map(([label,k])=><tr key={k}><th scope="row">{label}</th><td>{fmt(r.v1[k])}</td><td>{fmt(r.v4[k])}</td><td className={deltaClass(k,Math.round(r.v4[k]-r.v1[k]))}>{Math.round(r.v4[k]-r.v1[k])>0?'+':''}{fmt(r.v4[k]-r.v1[k])}</td></tr>)}</tbody></table></div>}
 {tab==='metrics'&&summary&&(summary.error?<p className="fgm-v4-warning">Podsumowanie niedostępne: {summary.error}</p>:<><ExchangeSummary report={summary[choice||'v4']} label={(choice||'v4').toUpperCase()}/><details><summary>Podsumowanie {(choice==='v1'?'V4':'V1')}</summary><ExchangeSummary report={summary[choice==='v1'?'v4':'v1']} label={choice==='v1'?'V4':'V1'}/></details></>)}
 {tab==='players'&&<><p>Zmiana liczby kart u {changed.length} członków. „Możliwy odbiorca” oznacza co najmniej jedną legalną kartę, nie gwarancję przydziału.</p><div className="fgm-v4-scroll"><table><thead><tr><th>Gracz</th><th>V1</th><th>V4</th><th>Możliwość</th></tr></thead><tbody>{czlonkowie.map(p=><tr key={p.id}><th scope="row">{p.nazwa}</th><td>{r.v1.received[String(p.id)]}</td><td className={deltaClass('received',r.v4.received[String(p.id)]-r.v1.received[String(p.id)])}>{r.v4.received[String(p.id)]}</td><td>{eligible.has(String(p.id))?'Tak':'Nie'}</td></tr>)}</tbody></table></div></>}
 {tab==='changes'&&<><h3>Nowe przydziały lub zmienieni dawcy</h3>{r.rows4.filter(x=>!r.rows1.some(y=>full(y)===full(x))).map(x=><p key={full(x)}>{x.od} → {x.do}: {x.karta} ({x.talia}) — {oldSlots.has(slot(x))?'zmiana dawcy':'nowy przydział'}</p>)}<h3>Usunięte przydziały</h3>{r.rows1.filter(x=>!newFull.has(full(x))&&!newSlots.has(slot(x))).map(x=><p key={full(x)}>{x.od} → {x.do}: {x.karta} ({x.talia})</p>)}</>}
 {tab==='plans'&&<div className="fgm-v4-plans">{[['V1',r.rows1],['V4',r.rows4]].map(([label,rows])=><div key={label}><h3>{label}</h3>{rows.map(x=><p key={full(x)}>{x.od} → {x.do}: {x.karta} ({x.talia})</p>)}</div>)}</div>}
 {canSaveLab&&<div className="fgm-v4-actions"><button onClick={saveLab}>Zapisz próbę do laboratorium</button><p>Plik lokalny zawiera dane kolekcji. Nie udostępniaj go.</p>{labNotice&&<p role="status">{labNotice}</p>}</div>}<section className="fgm-v4-choice"><h3>Wybierz rozpiskę</h3><div className="fgm-v4-actions">{['v1','v4'].map(a=><button key={a} aria-pressed={choice===a} disabled={publishing||(a==='v1'&&!v1Allowed)} onClick={()=>{setChoice(a);setNotice('');}}>{a.toUpperCase()} • {fmt(r[a].ammo)} AMMO</button>)}</div>{!v1Allowed&&<p className="fgm-v4-warning">V1 realizuje mniej ręcznych kart niż V4 — wybór V1 niedostępny.</p>}{choice&&<p>Wybrano {choice.toUpperCase()} · {rows.length} wysyłek · {r[choice].circles} kręgi.</p>}{activeExchange&&<p className="fgm-v4-warning">Publikacja zablokowana: istnieje aktywna rozpiska.</p>}{onPublish?<button disabled={publishing||!choice||(choice==='v1'&&!v1Allowed)||!rows?.length||!!activeExchange||status!=='done'||missingRewards.length>0} onClick={publish}>{publishing?'Zapisuję…':'Opublikuj wybraną rozpiskę'}</button>:<p>Tryb Preview — wybór jest symulacją. Brak zapisu do Firebase.</p>}{notice&&<p role="status">{notice}</p>}</section></>}
 </section>;
}
