import React,{useState} from 'react';

const number=n=>n==null?'—':Number(n).toLocaleString('pl-PL',{maximumFractionDigits:1});
const percent=n=>n==null?'—':number(n*100)+'%';
const signed=n=>n==null?'—':(n>0?'+':'')+number(n);
const date=n=>new Date(n).toLocaleDateString('pl-PL',{timeZone:'Europe/Warsaw'});
const strategy=s=>s?s.toUpperCase():'Nieznana strategia';
const statusLabels={missing:'Brak danych',observation:'Wstępna obserwacja',mixed:'Niejednoznaczne',investigate:'Kierunek do sprawdzenia',positive:'Powtarzalny wzrost V4',equal:'Brak różnicy'};
const ranking={investigate:0,mixed:1,positive:2,observation:3,equal:4,missing:5};
function Recommendation({metric:m,provisional}){
 const conclusion=m.status==='investigate'?m.direction:
  m.status==='positive'?'Zachowaj tę właściwość V4 jako hipotezę do kolejnych porównań.':
  m.status==='mixed'?'Sprawdź, przy jakich wejściach przewaga zmienia stronę; nie zmieniaj strategii na podstawie sumy.':
  m.status==='equal'?'Brak różnicy w tej próbie — nie ma podstaw do zmiany z tego powodu.':
  'Obserwuj kolejne zgodne porównania; nie oceniaj jeszcze skuteczności algorytmu.';
 return <article className={'ei-recommendation ei-insight-'+m.status}>
  <span className="ei-insight-status">{statusLabels[m.status]}</span>
  <h4>{m.label}</h4>
  <div className="ei-insight-numbers"><span>V1 <b>{number(m.a)}</b></span><span>V4 <b>{number(m.b)}</b></span><span>Różnica <b>{signed(m.delta)}</b></span></div>
  <p>{m.count} porównań · V4 wyżej {m.wins4} · remis {m.ties} · V1 wyżej {m.wins1}</p>
  <p><strong>Kierunek:</strong> {conclusion}</p>
  {m.opposing.length>0&&<p><strong>Kompromis:</strong> przeciwny kierunek w tych samych wymianach: {m.opposing.map(o=>o.label+' ('+o.count+')').join(', ')}.</p>}
  {m.opposing.length===0&&<p>Nie stwierdzono przeciwnego kierunku w dostępnych wspólnych metrykach; brakujące dane nie wykluczają kompromisu.</p>}
  {provisional&&<p>Niepełny kontekst porównania — tylko pojedyncza obserwacja.</p>}
 </article>;
}
function Evidence({group:g}){
 const c=g.concentration;
 return <details className="ei-block">
  <summary>Szczegółowe porównanie V1 / V4</summary>
  <p>Sumy liczone osobno dla każdej metryki, tylko gdy obie strony mają wynik. (n) = liczba par.</p>
  <div className="ei-compare"><span></span><strong>V1</strong><strong>V4</strong>{g.metrics.map(m=><React.Fragment key={m.key}><span>{m.label} <small>({m.count})</small></span><b>{number(m.a)}</b><b>{number(m.b)}</b></React.Fragment>)}</div>
  <p>Średni udział największego odbiorcy: V1 <b>{percent(c.a)}</b> · V4 <b>{percent(c.b)}</b> ({c.count}/{g.count} par). To opis koncentracji, nie ocena sprawiedliwości.</p>
  {g.tiers&&<><h4>EVENT — domknięcia wg priorytetu</h4>
   <p>{g.tiers.covered}/{g.count} par z obustronnymi danymi. Priorytet nie jest AMMO.</p>
   {g.tiers.metrics.length>0?<div className="ei-compare"><span>Priorytet</span><strong>V1</strong><strong>V4</strong>{g.tiers.metrics.map(m=><React.Fragment key={m.priority}><span>{m.priority}</span><b>{m.a}</b><b>{m.b}</b></React.Fragment>)}</div>:<p>{g.tiers.covered?'Brak domkniętych talii według priorytetu w tych parach.':'Brak porównywalnych priorytetów.'}</p>}
  </>}
 </details>;
}
function Observed({observed:o,summary:s}){
 return <details className="ei-block">
  <summary>Rozdział kart i realizacja wymian</summary>
  <div className="ei-insight-observed">
   <h4>Koncentracja rozdziału</h4>
   <p>Średni udział największego odbiorcy: <b>{percent(o.loads.topShare)}</b> ({o.loads.covered}/{s.rounds} planów). Odbiorcy z ≥3 kartami: {number(o.loads.threePlus)} / {number(o.loads.recipients)} wystąpień.</p>
   <p>Nie identyfikujemy graczy pomijanych w kolejnych wymianach.</p>
   <h4>Zakres i ręczne cele</h4>
   <p>Wysyłki / dopuszczeni nadawcy: {number(o.donors.sends)} / {number(o.donors.allowed)} ({o.donors.covered}/{s.rounds} planów). Dopuszczenie nie oznacza dostępności legalnej karty.</p>
   <p>W pełni spełnione dodatnie cele: {number(o.targets.fulfilled)} / {number(o.targets.players)}; karty na cele: {number(o.targets.allocated)} / {number(o.targets.cards)} ({o.targets.covered}/{s.rounds} planów z dodatnimi celami).</p>
   <h4>Realizacja wysyłek (oddzielnie od planu)</h4>
   <p>Potwierdzono {number(s.realization.confirmed)} z {s.realization.covered?number(s.realization.finalSends-s.realization.unknown):'—'} ocenionych wysyłek ({percent(s.realization.rate)}). Nieznane: {number(s.realization.unknown)}; dane końcowe: {s.realization.covered}/{s.closed} zakończeń.</p>
   <p>Zmienione sygnatury planu: {number(o.changed.count)} / {o.changed.covered} zakończeń z pomiarem. Zmiana sygnatury nie dowodzi utraty nagrody ani przyczyny zmiany.</p>
   <p>Zapisane operacje: {number(o.logs.replacements)} podmian, {number(o.logs.removals)} usunięć, {number(o.logs.reversals)} cofnięć potwierdzenia ({o.logs.covered}/{s.closed} zakończeń z logami).</p>
  </div>
 </details>;
}
export default function ExchangeIntelligenceInsights({analysis}){
 const [selected,setSelected]=useState(null);
 const {groups,pairs,summary,observed}=analysis;
 const group=groups.find(g=>g.key===selected)??groups[0];
 const cards=group?group.metrics.filter(m=>m.count).sort((a,b)=>ranking[a.status]-ranking[b.status]):[];
 return <section className="ei-block ei-insights" aria-label="Rekomendacje rozwoju">
  <h3>🧠 Rekomendacje rozwoju</h3>
  <p>{pairs} / {summary.rounds} rozpisek z porównaniem na wspólnych danych. Wyniki planowane.</p>
  {!group?<p role="status">Brak porównywalnych par V1/V4 — nie ma podstaw do oceny algorytmu.</p>:<>
   {groups.length>1&&<label className="ei-insight-picker">Grupa porównań
    <select value={group.key} onChange={e=>setSelected(e.target.value)}>
     {groups.map((g,i)=><option key={g.key} value={g.key}>{i+1}. {strategy(g.strategy)} · {date(g.to)} · {g.count} por.</option>)}
    </select>
   </label>}
   <p><strong>{strategy(group.strategy)}</strong> · {date(group.from)}{group.from!==group.to?' – '+date(group.to):''} · {group.count} par</p>
   <p className="ei-insight-context">Kontekst: sezon {group.seasonId??'—'}{group.eventEpoch?' · EVENT '+group.eventEpoch:''} · build {group.buildId?.slice(0,8)??'—'} · SHA {group.serverSha?.slice(0,8)??'—'}{group.lastRound!==null?' · '+(group.lastRound?'ostatnia runda':'nie ostatnia runda')+' · talie '+number(group.activeDecks):''}.</p>
   {groups.length>1&&<p>Nie łączymy różnych kontekstów. Wybierz grupę, aby zobaczyć jej własne wyniki.</p>}
   {(!group.complete||group.count<3)?<p role="status">Mała próba lub niepełny kontekst — tylko obserwacje, bez rekomendowania zmiany algorytmu.</p>:<p>Powtarzalność: minimum 3 wyniki w jednym kierunku i żadnego w przeciwnym w tej samej grupie. To nie jest dowód przewagi w przyszłości.</p>}
   <p>Kompromisy w dostępnych metrykach: {group.tradeoffs}/{group.count} par (w tej samej wymianie zysk w jednym i strata w innym wskaźniku).</p>
   {cards.slice(0,3).map(m=><Recommendation key={m.key} metric={m} provisional={!group.complete}/>)}
   {cards.length>3&&<details className="ei-block"><summary>Pozostałe obserwacje ({cards.length-3})</summary>{cards.slice(3).map(m=><Recommendation key={m.key} metric={m} provisional={!group.complete}/>)}</details>}
   <Evidence group={group}/>
  </>}
  <Observed observed={observed} summary={summary}/>
  <p className="ei-foot">Tryb doradczy. Bez automatycznej zmiany strategii. Dane archiwum nie dowodzą odebrania nagród ani pełnej integralności źródeł.</p>
 </section>;
}
