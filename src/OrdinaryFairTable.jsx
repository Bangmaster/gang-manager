import React from 'react';
import {ordinaryTableRows} from './ordinaryFairHistory.mjs';
import './eventV4Preview.css';

// Same layout and row rules as the FAIR TRADE panel of EVENT V4.
export default function OrdinaryFairTable({input,kind,history,rows,nonSenders=[]}){
 const players=ordinaryTableRows({input,kind,waitStreak:history.waitStreak,estimated:history.estimated});
 const idle=new Map(nonSenders.map(p=>[p.id,p.state]));
 const received=new Map();for(const w of rows??[])received.set(w.do,(received.get(w.do)??0)+1);
 return <div className="ev4-fair" aria-label="FAIR TRADE" data-testid="ordinary-fair-trade">
  <h3>⚖️ FAIR TRADE · SMART CIRCLE</h3>
  <p>{history.ready&&history.rounds>0?`${history.rounds} zakończonych ${kind==='złote'?'złotych':'diamentowych'} wymian w dostępnej historii.`:history.reason} Licznik oznacza rundy bez potwierdzonej wysyłki do gracza, nie liczbę zmarnowanych okazji.{history.estimatedRounds>0?' Znak ≈ to przybliżenie ze starszych wymian.':''}</p>
  {players.length===0&&<p>Brak rozpoznanych pomijanych graczy lub kręgów do przygotowania.</p>}
  {players.map(p=>{const n=received.get(p.name)??0;return <div className="ev4-fair-row" key={p.id}>
   <div><strong>{p.name}</strong><small>Brakuje {p.missing} kart · {p.available?`${p.available} dostępnych kart`:'brak dostępnej karty'}{p.near?' · cel: 4':''}</small>{idle.has(p.id)&&<small>{idle.get(p.id)==='none'?'🔴 Brak duplikatów':'🟠 Duplikaty niepotrzebne'}</small>}</div>
   <span className={p.streak>=3?'ev4-fair-warn':''}>{p.streak===null?'brak historii':`${p.estimated?'≈ ':''}${p.streak} bez kart`}</span>
   {rows&&n>0&&<small className="ev4-fair-result">Przydzielono {n} · {p.near&&p.missing-n<=4?'krąg przygotowany w podglądzie':`pozostanie ${p.missing-n}`}</small>}
  </div>;})}
 </div>;
}
