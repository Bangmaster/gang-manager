import React from 'react';
import './eventV4Preview.css';
const fmt=n=>n.toLocaleString('pl-PL');
export default function ExchangeSummary({report,label='V4'}){
 if(!report)return null;
 const {event,players,closures}=report;
 return <div className="unified-trade" data-testid="unified-summary">
  <section className="unified-benefit"><h3>🏆 Po tej wymianie gang zamknie — {label}</h3>
   <p>{report.circles} kręgi · {closures.length} talii · {report.sends} wysyłek · {report.receivers} odbiorców</p>
   {!closures.length&&<p>Brak nowych kompletów talii.</p>}
   {closures.map(g=><div key={JSON.stringify([g.player,g.id])}><b>{g.player}</b> — {g.name} · K{g.run} <span>{event?'priorytet '+fmt(g.priority):g.ammo===null?'nagroda nieznana':'+'+fmt(g.ammo)+' AMMO'}</span></div>)}
   {players.filter(p=>p.circle).map(p=><p key={p.id} className="unified-circle">👑 {p.name} — komplet kręgu K{p.run}</p>)}
   {!event&&<p><strong>{report.unknownAmmo?'Znana część nagród: ':'Łącznie z progami: '}{fmt(report.knownAmmo)} AMMO</strong></p>}
   {event&&<p>Priorytety są kolejnością strategiczną, nie sumą AMMO.</p>}
  </section>
  <section className="unified-receivers"><h3>👥 Podsumowanie odbiorców — {label}</h3>
   {!players.length&&<p>Brak przydzielonych kart.</p>}
   {players.map(p=><article key={p.id} className="unified-player"><strong>{p.name}</strong> · {p.cards.length} kart · K{p.run} <small>{p.before}/{p.total} → {p.after}/{p.total}</small>
    {p.exception&&<p className="unified-circle">👑 Wyjątek — pełny krąg</p>}
    {p.groups.map(g=><div key={g.id} className={'unified-deck'+(g.complete?' unified-complete':'')}><b>{g.name}</b> · {g.before}/{g.total} → {g.after}/{g.total}
     {g.complete&&<strong> 🏆 KOMPLET</strong>}{g.cards.map(c=><div key={c.card}>{c.card} <small>← {c.donor}</small></div>)}
    </div>)}
    {p.crossed.map(t=><p key={t.n}>🎯 Próg {t.n} kart{t.ammo===null?' (model V1)':' · +'+fmt(t.ammo)+' AMMO'}</p>)}
   </article>)}
  </section>
 </div>;
}
