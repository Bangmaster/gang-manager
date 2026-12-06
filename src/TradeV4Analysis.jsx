import React,{useCallback,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {analyze,autoTargets,verdict,metricLabels} from './v4Analysis.mjs';
import {startTargeted} from './v4TargetController.mjs';
const fmt=n=>n.toLocaleString('pl-PL');
const diff=(a,b)=>{const n=b-a;return (n>0?'+':'')+fmt(n);};
const cls=n=>n>0?'fgm-v4-up':n<0?'fgm-v4-down':'';
function Summary({base,other,label}){
 const v=verdict(base,other);
 return <div className="fgm-v4-summary"><h3 className={v.tone==='up'?'fgm-v4-up':v.tone==='down'?'fgm-v4-down':''}>{v.title} · {label}</h3><p>{v.explanation}</p>{v.plus.length>0&&<p className="fgm-v4-up">V4 zyskuje: {v.plus.map(x=>x.label+' +'+fmt(x.delta)).join(' • ')}</p>}{v.minus.length>0&&<p className="fgm-v4-down">V4 traci: {v.minus.map(x=>x.label+' '+fmt(x.delta)).join(' • ')}</p>}<p>Prognoza po wykonaniu wszystkich wysyłek; nie gwarancja nagród ani wyniku sezonu.</p></div>;
}
export default function TradeV4Analysis({input,result,hidden}){
 const [targets,setTargets]=useState(()=>autoTargets(input)),[targeted,setTargeted]=useState(null),[status,setStatus]=useState(''),[onlyChanges,setOnlyChanges]=useState(false);
 const job=useRef(null);
 const cancel=useCallback(()=>{const active=job.current;job.current=null;active?.cancel();},[]);
 useLayoutEffect(()=>cancel,[cancel]);
 const data=useMemo(()=>({a:analyze(input,result.rows1),b:analyze(input,result.rows4)}),[input,result]);
 const {a,b}=data, t=targeted?.analysis;
 const mismatch=['ammo','circles','priority_circles','prepared','diamonds','decks','threshold80','threshold60','sends','receivers','unused_donors'].some(k=>a.metrics[k]!==result.v1[k]||b.metrics[k]!==result.v4[k]);
 const start=()=>{if(job.current)return;setTargeted(null);setStatus('Obliczam V1 celowany…');const j=startTargeted(input,targets);job.current=j;j.promise.then(out=>{if(job.current!==j)return;job.current=null;if(out.status!=='done'){setStatus(out.error||out.status);return;}try{setTargeted({analysis:analyze(input,out.rows),targets:{...targets}});setStatus('V1 celowany — obliczenia zakończone');}catch(e){setStatus(e.message);}});};
 const edit=(id,n)=>{cancel();setTargeted(null);setStatus('');setTargets(old=>{const next={...old};if(n)next[id]=n;else delete next[id];return next;});};
 const near=a.players.filter(p=>p.before>=1&&p.before<=4);
 const pairs=a.players.map((p,i)=>[p,b.players[i],t?.players[i]]);
 const decks=p=>new Map(p.closedDecks.map(d=>[d.talia,d.ammo]));
 const waiting=status==='Obliczam V1 celowany…';
 if(mismatch)return <p className="fgm-v4-warning">Analiza szczegółowa niedostępna: rozbieżność metryk. Skorzystaj z podstawowego porównania.</p>;
 return <div hidden={hidden} className="fgm-v4-analysis">
 <Summary base={a.metrics} other={b.metrics} label="V1 standard"/>
 <details open><summary>🎯 Priorytetowe kręgi ({near.length})</summary>
 {!near.length&&<p>Brak członków z 1–4 brakującymi kartami.</p>}
 {near.map(p=>{const i=a.players.indexOf(p),q=b.players[i],z=t?.players[i];return <article key={p.id}><strong>{p.name} · krąg {p.run}</strong><p>Brakuje {p.before}: {p.missing.filter(k=>k.typ==='złota').length} zł. / {p.missing.filter(k=>k.typ==='diamentowa').length} 💎</p><p>Po wymianie brakuje: V1 <b>{p.after}</b> • V4 <b className={cls(p.after-q.after)}>{q.after}</b>{z&&<> • Celowany <b>{z.after}</b></>}</p>{q.circle&&<p className="fgm-v4-up">V4 domyka krąg</p>}{q.prepared&&<p className="fgm-v4-up">V4 przygotowuje kolejną wymianę</p>}<ul>{q.missing.map(k=><li key={JSON.stringify([k.talia,k.karta])}>{k.typ==='złota'?'⭐':'💎'} {k.karta} ({k.talia}) — {k.assigned?'V4: '+k.assigned:k.donors.length?k.donors.length+' możliwych dawców':k.typ===(input.params.typWymiany==='złote'?'złota':'diamentowa')?'brak dawcy':'inny rodzaj wymiany'}</li>)}</ul></article>;})}<p>Możliwy dawca nie oznacza gwarancji — jedna wysyłka na osobę, możliwe konflikty.</p></details>
 <details><summary>🏆 Zamykane talie i progi</summary>{pairs.map(([p,q,z])=>{const x=decks(p),y=decks(q),w=z?decks(z):new Map();const all=[...new Set([...x.keys(),...y.keys(),...w.keys()])];if(!all.length&&!p.crossed.length&&!q.crossed.length&&!z?.crossed.length)return null;return <article key={p.id}><strong>{p.name}</strong>{all.map(n=><p key={n}>{n}: V1 {x.has(n)?'✓ +'+fmt(x.get(n)):'—'} • V4 <span className={cls(Number(y.has(n))-Number(x.has(n)))}>{y.has(n)?'✓ +'+fmt(y.get(n)):'—'}</span>{z&&<> • Celowany {w.has(n)?'✓ +'+fmt(w.get(n)):'—'}</>}</p>)}{[p,q,...(z?[z]:[])].map((v,i)=>v.crossed.length>0&&<p key={i}>{['V1','V4','Celowany'][i]} progi: {v.crossed.map(k=>k.n+' (+'+fmt(k.ammo)+')').join(', ')}</p>)}</article>;})}</details>
 <details><summary>👥 Szczegóły odbiorców</summary><label><input type="checkbox" checked={onlyChanges} onChange={e=>setOnlyChanges(e.target.checked)}/> Tylko zmienione przydziały</label>{pairs.filter(([p,q])=>!onlyChanges||JSON.stringify(p.cards)!==JSON.stringify(q.cards)).map(([p,q,z])=><article key={p.id}><strong>{p.name}</strong><p>Karty V1 {p.cards.length} • V4 <b className={cls(q.cards.length-p.cards.length)}>{q.cards.length}</b> ({diff(p.cards.length,q.cards.length)}){z&&<> • Celowany {z.cards.length}</>}</p><p>AMMO V1 {fmt(p.ammo)} • V4 {fmt(q.ammo)}{z&&<> • Celowany {fmt(z.ammo)}</>}</p>{[p,q,...(z?[z]:[])].map((v,i)=><div key={i}><b>{['V1','V4','Celowany'][i]}</b><ul>{v.cards.map(k=><li key={JSON.stringify([k.talia,k.karta])}>{k.karta} ({k.talia}) ← {k.assigned}</li>)}</ul></div>)}</article>)}</details>
 <details><summary>⚖ Porównaj z V1 celowanym</summary><p>Automatyczne cele: osoby z 1–4 brakami ogółem, liczba kart aktualnego typu. Możesz je zmienić. V1 celowany jest dodatkowym punktem odniesienia, nie opcją publikacji w V4. Używa rzeczywistego starego algorytmu, kolejność i ręczne ustawienia mogą zmienić wynik.</p><div className="fgm-v4-targets">{a.players.map(p=><label key={p.id}>{p.name}<select aria-label={'Cel '+p.name} value={targets[p.id]||0} disabled={waiting} onChange={e=>edit(p.id,Number(e.target.value))}>{[0,1,2,3,4].map(n=><option key={n} value={n}>{n}</option>)}</select></label>)}</div><div className="fgm-v4-actions"><button disabled={waiting} onClick={()=>{cancel();setTargets(autoTargets(input));setTargeted(null);setStatus('');}}>Przywróć cele automatyczne</button><button disabled={waiting||!Object.keys(targets).length} onClick={start}>Przelicz V1 celowany</button>{waiting&&<button onClick={()=>{cancel();setStatus('Anulowano');}}>Anuluj celowany</button>}</div><p role="status">{status}</p>{t&&<><Summary base={t.metrics} other={b.metrics} label="V1 celowany"/><div className="fgm-v4-scroll"><table><thead><tr><th>Metryka</th><th>V1</th><th>Cel.</th><th>V4</th></tr></thead><tbody>{metricLabels.map(([k,label])=><tr key={k}><th scope="row">{label}</th><td>{fmt(a.metrics[k])}</td><td>{fmt(t.metrics[k])}</td><td>{fmt(b.metrics[k])}</td></tr>)}</tbody></table></div></>}</details>
 </div>;
}
