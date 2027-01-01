import React from 'react';
import './eventV4Preview.css';

const spareLabel=(n,kind)=>{
 const gold=kind==='złote',few=n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14);
 return n===1?`1 ${gold?'złoty':'diamentowy'} duplikat`:few?`${n} ${gold?'złote':'diamentowe'} duplikaty`:`${n} ${gold?'złotych':'diamentowych'} duplikatów`;
};
// The administrator decides; the button only flips the existing receiver filter.
export default function OrdinaryDonorCheck({players,kind,excluded,onToggle,disabled=false}){
 return <section className="ev4-fair" aria-label="Brak duplikatów" data-testid="ordinary-no-duplicates">
  <h3>📦 Nic nie wyślą · {kind}</h3>
  {players.length===0?<p>Każdy, komu brakuje kart tego rodzaju, ma coś do wysłania.</p>:<p>Według kart zaznaczonych w aplikacji. Przed wyłączeniem sprawdź, czy gracz ma je aktualne.</p>}
  {players.map(p=>{const off=excluded.includes(p.id);return <div className="ev4-fair-row" key={p.id}>
   <div><strong>{p.name}</strong><small>{p.state==='none'?`🔴 Brak ${kind==='złote'?'złotych':'diamentowych'} duplikatów`:`🟠 Ma ${spareLabel(p.spare,kind)}, nikt nie potrzebuje`}{off?' · bez odbioru':''}</small></div>
   <button type="button" className="ev4-fair-toggle" aria-pressed={off} aria-label={(off?'Przywróć odbiór ':'Wyłącz z odbioru ')+p.name} disabled={disabled} onClick={()=>onToggle(p.id)}>{off?'Przywróć':'Wyłącz z odbioru'}</button>
  </div>;})}
 </section>;
}
