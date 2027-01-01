import React from 'react';
import './eventV4Preview.css';

// Adjective forms: one / few / many. EVENT cards need no kind.
const KINDS={'złote':['złoty ','złote ','złotych '],'diamentowe':['diamentowy ','diamentowe ','diamentowych '],event:['','','']};
const spareLabel=(n,[one,few,many])=>n===1?`1 ${one}duplikat`:n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?`${n} ${few}duplikaty`:`${n} ${many}duplikatów`;
// The administrator decides; the button only flips the existing receiver filter.
export default function OrdinaryDonorCheck({players,kind,excluded,onToggle,disabled=false}){
 const forms=KINDS[kind];
 return <section className="ev4-fair" aria-label="Brak duplikatów" data-testid={kind==='event'?'event-no-duplicates':'ordinary-no-duplicates'}>
  <h3>📦 Nic nie wyślą · {kind}</h3>
  {players.length===0?<p>Każdy, komu brakuje kart{kind==='event'?'':' tego rodzaju'}, ma coś do wysłania.</p>:<p>Według kart zaznaczonych w aplikacji. Przed wyłączeniem sprawdź, czy gracz ma je aktualne.</p>}
  {players.map(p=>{const off=excluded.includes(p.id);return <div className="ev4-fair-row" key={p.id}>
   <div><strong>{p.name}</strong><small>{p.state==='none'?`🔴 Brak ${forms[2]}duplikatów`:`🟠 Ma ${spareLabel(p.spare,forms)}, nikt nie potrzebuje`}{off?' · bez odbioru':''}</small></div>
   <button type="button" className="ev4-fair-toggle" aria-pressed={off} aria-label={(off?'Przywróć odbiór ':'Wyłącz z odbioru ')+p.name} disabled={disabled} onClick={()=>onToggle(p.id)}>{off?'Przywróć':'Wyłącz z odbioru'}</button>
  </div>;})}
 </section>;
}
// Same mark inside the FAIR TRADE rows.
export const NonSenderMark=({state})=>state?<small>{state==='none'?'🔴 Brak duplikatów':'🟠 Duplikaty niepotrzebne'}</small>:null;
