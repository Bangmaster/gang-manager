import React from 'react';
import {ordinaryTableRows} from './ordinaryFairHistory.mjs';
import './eventV4Preview.css';

export default function OrdinaryFairTable({input,kind,history,rows,label}){
 const players=ordinaryTableRows({input,kind,waitStreak:history.waitStreak,estimated:history.estimated});
 const received=new Map();for(const w of rows??[])received.set(w.do,(received.get(w.do)??0)+1);
 const color=kind==='złote'?'złote':'diamentowe';
 return <div className="ev4-fair" aria-label="FAIR TRADE" data-testid="ordinary-fair-trade">
  <h3>⚖️ FAIR TRADE · {kind==='złote'?'ZŁOTE':'DIAMENTOWE'}</h3>
  <p>Od najbliższych zamknięcia kręgu. {history.ready&&history.rounds>0?`Zakończone ${color} wymiany: ${history.rounds}, od ${new Date(history.since).toLocaleDateString('pl-PL')}.`:history.reason}</p>
  <p>Licznik to rundy bez potwierdzonej wysyłki do gracza, nie zmarnowane okazje.{history.estimatedRounds>0?' Znak ≈ oznacza przybliżenie ze starszych wymian (po nickach, bez filtrów z tamtego dnia).':''} Tabelka nie zmienia przydziału.</p>
  {players.length===0&&<p>Nikomu nie brakuje kart z tej wymiany.</p>}
  {players.map(p=>{const n=received.get(p.name)??0,left=p.missing-n;return <div className="ev4-fair-row" key={p.id}>
   <div><strong>{p.name}</strong><small>Brakuje {p.missing} kart ({p.gold} zł. · {p.diamond} 💎)</small><small>{p.available?`dostępne ${color} karty: ${p.available}`:`brak dostępnej karty`}{p.near?(p.available>=p.missing-4?' · cel: 4':` · cel 4 nieosiągalny w tej wymianie`):''}</small></div>
   <span className={p.streak>=3?'ev4-fair-warn':''}>{p.streak===null?'brak historii':`${p.estimated?'≈ ':''}${p.streak} bez kart`}</span>
   {rows&&n>0&&<small className="ev4-fair-result">{label}: przydzielono {n} · {left===0?'krąg domknięty w podglądzie':p.near&&left<=4?'krąg przygotowany w podglądzie':`pozostanie ${left}`}</small>}
   <details className="ev4-fair-cards"><summary>Czego brakuje ({p.cards.length})</summary>
    {!p.open&&<small>Gracz wyłączony z tej wymiany w filtrach.</small>}
    <ul>{p.cards.map(c=><li key={JSON.stringify([c.deck,c.card])}><b>{c.card}</b> ({c.deck}) — {c.donors.length?'ma: '+c.donors.join(', '):'nikt nie ma duplikatu'}</li>)}</ul>
   </details>
  </div>;})}
 </div>;
}
