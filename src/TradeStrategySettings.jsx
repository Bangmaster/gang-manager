import React from 'react';
import './tradeV4Preview.css';
import {STRATEGIES} from './tradeStrategyCore.mjs';
export const strategyNames={'max-profit':'MAX PROFIT','balanced':'BALANCED','fair-play':'FAIR PLAY'};
const descriptions={'max-profit':'Priorytety strategiczne i maksymalizacja korzyści.','balanced':'Domykanie 1–2 kart; kolejne tylko bez odbierania innym możliwości.','fair-play':'Najpierw możliwie najwięcej odbiorców, potem kolejne karty.'};
export function StrategyPicker({strategy,onStrategy,disabled=false}){
 return <section className="trade-strategy"><h3>Strategia wymiany</h3><div className="trade-strategy-buttons">{STRATEGIES.map(id=><button type="button" key={id} disabled={disabled} aria-pressed={strategy===id} onClick={()=>onStrategy(id)}>{strategyNames[id]}</button>)}</div><p>{descriptions[strategy]}</p></section>;
}
export function PlayerDirectives({members,excludedReceivers,excludedDonors,targets,onReceiver,onDonor,onTarget,maximum=20,disabled=false}){
 return <div className="trade-directives"><p>Ręczna liczba oznacza wymagany przydział i nieprzekraczalną liczbę kart. AUTO pozostawia decyzję strategii.</p>
 {members.map(p=>{const id=String(p.id),receiver=!excludedReceivers.includes(id),donor=!excludedDonors.includes(id);return <article className="trade-directive" key={id}>
  <strong>{p.nazwa}</strong>
  <div className="trade-directive-checks">
   <label><input type="checkbox" checked={receiver} disabled={disabled} onChange={()=>onReceiver(id)}/> Odbiorca {p.nazwa}</label>
   <label><input type="checkbox" checked={donor} disabled={disabled} onChange={()=>onDonor(id)}/> Nadawca {p.nazwa}</label>
  </div>
  {!receiver&&<p className="trade-block">Bez odbioru</p>}{!donor&&<p className="trade-block">Zablokowana wysyłka</p>}
  <label className="trade-directive-count">Dokładnie <select aria-label={'Dokładnie '+p.nazwa} disabled={disabled||!receiver} value={receiver?(Object.hasOwn(targets,id)?targets[id]:'auto'):0} onChange={e=>onTarget(id,e.target.value)}><option value="auto">AUTO</option>{Array.from({length:maximum+1},(_,n)=><option key={n} value={n}>{n}</option>)}</select></label>
 </article>;})}
 </div>;
}
export function RequestedCards({members,targets,received}){
 const requests=Object.entries(targets).map(([id,n])=>({id,n,actual:received[id]??0}));
 if(!requests.length)return null;
 return <section className="trade-requested"><h3>Ręczne przydziały</h3>{requests.map(({id,n,actual})=><div key={id}><strong>{members.find(p=>String(p.id)===id)?.nazwa??id}: {actual} / {n}</strong>{actual<n?<p className="trade-block" role="status">Brak wymaganej liczby kart: {n-actual}</p>:<p>Dyspozycja wykonana</p>}</div>)}</section>;
}
