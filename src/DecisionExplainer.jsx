import React from 'react';
const fmt=n=>Number(n).toLocaleString('pl-PL');
const labels={circles:'pełne kręgi',ammo:'AMMO z talii',threshold80:'próg 80',decks:'zamknięte talie',prepared_decks:'przygotowane talie',sends:'wysyłki',long_wait:'długie oczekiwanie',receivers:'odbiorcy',concentration:'koncentracja (mniej = lepiej)',engagement_credit:'zaangażowanie',diamond_rewards:'diamenty (80/135)'};
const signed=n=>(n>0?'+':'')+fmt(n);
function Diff({d}){
 return <><strong>{d.outcome==='tie'?'Remis według rankingu':d.outcome==='better'?'Wybrana rozpiska lepsza':'Alternatywa lepsza w tym porównaniu'}{d.criterion?' · '+labels[d.criterion]:''}</strong><small>{Object.entries(d.delta).filter(([,v])=>v!==0).map(([k,v])=>labels[k]+': '+signed(v)).join(' · ')||'Brak różnic w metrykach.'}</small></>;
}
const rowText=r=>r.od+' → '+r.do+' · '+r.talia+' · '+r.karta;
export default function DecisionExplainer({data,error}){
 if(!data)return <section className="reward-explainer"><h3>DECISION EXPLAINER 1.0</h3><p role="status">{error?'Analiza niedostępna. Rozpiska pozostaje bez zmian.':'Brak danych analizy – odśwież Preview.'}</p></section>;
 const {metrics:m,donors:d}=data;
 return <section className="reward-explainer" aria-label="DECISION EXPLAINER 1.0">
 <h3>DECISION EXPLAINER 1.0</h3><p className="sr-gold">FAMILY · INTELLIGENCE SYSTEM</p>
 <p>Prognoza dla REWARD 2.0: {fmt(m.ammo)} AMMO · {m.circles} kręgi · {m.decks} talie · {m.sends} wysyłki.</p>
 <small>Analiza wyniku, nie zapis procesu decyzyjnego. Nagrody są prognozą. Historia priorytetów neutralna w Preview.</small>
 <details open><summary>Podsumowanie strategiczne</summary>{data.references.map(r=><article key={r.id}><h4>{r.id==='v1'?'Względem V1':'Względem starego V4'}</h4><Diff d={r}/></article>)}</details>
 <details><summary>Analiza graczy ({data.players.length})</summary>{data.players.map(p=><details key={p.id}><summary>{p.name} · {p.before} → {p.after} kart · {fmt(p.metrics.ammo)} AMMO</summary><p>{p.metrics.circles?'Pełny krąg. ':''}{p.metrics.threshold80?'Osiągnięcie progu 80. ':''}{p.metrics.diamond_rewards} 💎 (prognoza) · {p.rows.length} kart</p>
 {p.closed.map(x=><p key={x.name}>Zamknięta: {x.name} · {fmt(x.ammo)} AMMO</p>)}{p.prepared.map(x=><p key={x.name}>Przygotowana: {x.name} · pozostało {x.remaining} kart drugiego rodzaju</p>)}
 {!p.closed.length&&!p.prepared.length&&!p.metrics.threshold80&&!p.metrics.circles&&<p>Postęp kolekcji bez natychmiastowej nagrody lub przygotowania talii według modelu.</p>}
 <ul>{p.rows.map((r,i)=><li key={i}>{rowText(r)}</li>)}</ul></details>)}</details>
 <details><summary>Analiza decyzji ({data.decisions.length})</summary><small>Usunięcie jednej wysyłki oraz sprawdzone zamienniki od tego samego dawcy. Pozostałe przydziały niezmienione. Różnice: wybrana minus alternatywa; nie dowód optimum. Skutki usunięcia kart nie sumują się — jedna nagroda może zależeć od kilku wysyłek.</small>
 {data.decisions.map((x,i)=><details key={i}><summary>{x.row.od} → {x.row.do} · {x.row.karta}</summary><article><h4>Bez tej wysyłki</h4><Diff d={x.removal}/></article><article><h4>Najlepszy sprawdzony zamiennik</h4>{x.replacement?<><p>{rowText(x.replacement.row)}</p><Diff d={x.replacement}/></>:<p>{x.inspected===0&&x.total>0?'Nie sprawdzono zamienników w dostępnym budżecie.':'Brak znalezionego legalnego zamiennika.'}</p>}<small>Sprawdzono {x.inspected}/{x.total} krawędzi · legalne: {x.legal}. {x.complete?'Zakres lokalny wyczerpany.':'Wynik częściowy – ograniczony budżet.'}</small></article></details>)}
 <small>{data.limited?'Nie wszystkie zamienniki zostały sprawdzone.':'Sprawdzono wszystkie zamienniki w opisanym zakresie.'}</small></details>
 <details><summary>Analiza dawców: {d.used}/{d.maximum}</summary><p>Legalni kandydaci na dawców: {d.eligible}. Maksimum dopasowania bez priorytetów strategicznych: {d.maximum}.</p>
 <p>Niewykorzystani z legalną krawędzią: {d.unusedEligible.join(', ')||'brak'}.</p><p>Bez legalnej krawędzi w tej wymianie: {d.noLegalEdge.join(', ')||'brak'}.</p>
 <p>Potencjalni odbiorcy bez przydziału: {d.unservedEligible.join(', ')||'brak'}. Sama możliwość nie oznacza, że wszystkie przydziały można zrealizować równocześnie.</p>
 {d.used<d.maximum&&<p>Nie osiągnięto surowego maksimum. Nie udowodniono, że dodatkowe wysyłki są niemożliwe przy zachowaniu priorytetów.</p>}</details>
 </section>;
}
