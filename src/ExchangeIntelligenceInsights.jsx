import React,{useState} from 'react';
import {buildExchangeAdvice} from './exchangeIntelligenceInsights.mjs';

const number=n=>n==null?'—':Number(n).toLocaleString('pl-PL',{maximumFractionDigits:1});
const percent=n=>n==null?'—':number(n*100)+'%';
const signed=n=>n==null?'—':(n>0?'+':'')+number(n);
const date=n=>new Date(n).toLocaleDateString('pl-PL',{timeZone:'Europe/Warsaw'});
const strategy=s=>s?s.toUpperCase():'Nieznana strategia';
const labels={ammo:'Nagrody AMMO',circles:'Domykanie kręgów',decks:'Zamknięte talie (suma u wszystkich graczy)',receivers:'Zasięg wymiany',prepared:'Gracze przygotowani do kręgu (zostały 4 karty)',sends:'Wykorzystanie wysyłek',targets:'Realizacja ręcznych celów',targetCards:'Karty na ręczne cele'};
const shortLabels={ammo:'AMMO',circles:'Kręgi',decks:'Zamknięte talie',receivers:'Odbiorcy',prepared:'Gracze przygotowani do kręgu',sends:'Wysyłki',targets:'Ręczne cele',targetCards:'Karty na cele'};
const actions={ammo:'Sprawdź, czy V4 może domykać więcej wysoko nagradzanych talii.',circles:'Przetestuj wariant V4 lepiej domykający kręgi.',decks:'Przetestuj zmianę priorytetów zamykania talii.',receivers:'Sprawdź, czy dostępne karty można rozdzielić na więcej odbiorców.',prepared:'Sprawdź, czy można przygotować więcej graczy do zamknięcia kręgu w kolejnej wymianie.',sends:'Sprawdź niewykorzystane legalne przydziały. Więcej wysyłek nie zawsze oznacza większą korzyść.',targets:'Sprawdź, czy więcej ręcznych celów da się zrealizować legalnymi przydziałami.',targetCards:'Sprawdź, czy można przeznaczyć więcej kart na ręczne cele.'};
// Opposing metrics carry only the analytics label; show the same names as the cards.
const publicNames={Talie:'Zamknięte talie','Przygotowane do 4 braków':'Gracze przygotowani do kręgu'};
const publicName=label=>publicNames[label]??label;
// Only the published algorithm is a plan; the other side was calculated, never sent.
const sides=published=>published==='v1'?['V1 – plan','V4 – symulacja']:published==='v4'?['V1 – symulacja','V4 – plan']:['V1 – wyliczenie','V4 – wyliczenie'];
const statusLabels={missing:'Brak danych',observation:'Wstępna obserwacja',mixed:'Zmienny wynik',investigate:'Warto ulepszyć',positive:'Warto zachować',equal:'Brak różnicy'};
function Recommendation({metric:m,provisional,published}){
 const early=m.count<3;
 const [side1,side4]=sides(published);
 const repeated=m.status==='investigate';
 const mixed=m.status==='mixed';
 const conclusion=repeated?actions[m.key]??m.direction:mixed?'Sprawdź, kiedy V4 wypada gorzej, a kiedy lepiej.':'Zbierz kolejne porównania, zanim zmienisz algorytm.';
 return <article className={'ei-recommendation ei-insight-'+m.status}>
  <span className="ei-insight-status">{repeated?'🟠 WARTO ULEPSZYĆ':early?'⚪ Za wcześnie na ocenę':'🟡 ZWRÓĆ UWAGĘ'}</span>
  <h4>{labels[m.key]??m.label}</h4>
  <p>{mixed?'V4 w części wymian wygrywa, a w części przegrywa.':repeated?'V4 powtarzalnie osiąga niższy wynik niż V1.':'V4 osiągnął niższy wynik przynajmniej raz. To jeszcze nie trend.'}</p>
  <div className="ei-insight-numbers"><span>{side1} <b>{number(m.a)}</b></span><span>{side4} <b>{number(m.b)}</b></span></div>
  <p><strong>{repeated?'Co ulepszyć?':'Co sprawdzić?'}</strong> {conclusion}</p>
  {!!m.opposing.length&&<p><strong>Na co uważać?</strong> Nie trać korzyści w innych wskaźnikach. W tych samych wymianach przeciwny wynik: {m.opposing.map(o=>publicName(o.label)).join(', ')}.</p>}
  <small>V4 słabiej: {m.wins1}/{m.count} porównań{mixed?' · V4 lepiej: '+m.wins4:''}.{provisional?' Niepełny kontekst.':m.count<5?' Mała próbka.':''}</small>
 </article>;
}
function MetricDetails({metric:m}){
 return <div className="ei-history"><strong>{publicName(m.label)} · {statusLabels[m.status]}</strong>
  <span>V1 {number(m.a)} · V4 {number(m.b)} · różnica {signed(m.delta)}</span>
  <span>{m.count} porównań · V4 wyżej {m.wins4} · remis {m.ties} · V1 wyżej {m.wins1}</span>
  {m.opposing.length>0&&<small>Przeciwny kierunek: {m.opposing.map(o=>publicName(o.label)+' ('+o.count+')').join(', ')}.</small>}
 </div>;
}
function Evidence({group:g}){
 const c=g.concentration;
 return <details className="ei-block">
  <summary>Szczegółowe porównanie V1 / V4</summary>
  <p>Sumy liczone osobno dla każdej metryki, tylko gdy obie strony mają wynik. (n) = liczba par.</p>
  <div className="ei-compare"><span></span><strong>V1</strong><strong>V4</strong>{g.metrics.map(m=><React.Fragment key={m.key}><span>{publicName(m.label)} <small>({m.count})</small></span><b>{number(m.a)}</b><b>{number(m.b)}</b></React.Fragment>)}</div>
  <p>Średni udział największego odbiorcy: V1 <b>{percent(c.a)}</b> · V4 <b>{percent(c.b)}</b> ({c.count}/{g.count} par). To opis koncentracji, nie ocena sprawiedliwości.</p>
  {g.tiers&&<><h4>EVENT — domknięcia wg priorytetu</h4>
   <p>{g.tiers.covered}/{g.count} par z obustronnymi danymi. Priorytet nie jest AMMO.</p>
   {g.tiers.metrics.length>0?<div className="ei-compare"><span>Priorytet</span><strong>V1</strong><strong>V4</strong>{g.tiers.metrics.map(m=><React.Fragment key={m.priority}><span>{m.priority}</span><b>{m.a}</b><b>{m.b}</b></React.Fragment>)}</div>:<p>{g.tiers.covered?'Brak zamkniętych talii według priorytetu w tych parach.':'Brak porównywalnych priorytetów.'}</p>}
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
 const advice=buildExchangeAdvice(group);
 const {issues,watch,good,visible,incomplete}=advice;
 const realization=summary.realization;
 return <section className="ei-block ei-insights" aria-label="Rekomendacje rozwoju">
  <h3>🧠 Doradca FAMILY</h3>
  {!group?<p role="status">Za mało danych do oceny generatora. Zbieraj porównania V1 i V4 na tych samych danych.</p>:<>
   {groups.length>1&&<label className="ei-insight-picker">Grupa porównań
    <select value={group.key} onChange={e=>setSelected(e.target.value)}>
     {groups.map((g,i)=><option key={g.key} value={g.key}>{i+1}. {strategy(g.strategy)} · {date(g.to)} · {g.count} por.</option>)}
    </select>
   </label>}
   <p><strong>{strategy(group.strategy)}</strong> · {group.count} porównań</p>
   <div className="ei-advice-banner" role="status">
    <strong>{issues.length?'🟠 Warto ulepszyć · '+issues.length:group.count<3?'⚪ Za wcześnie na ocenę':watch.length?'🟡 Są wyniki, którym warto się przyjrzeć':incomplete?'⚪ Potrzeba więcej obserwacji':'🟢 Nie wykryto powtarzalnych słabości'}</strong>
    <p>{issues.length?'Najważniejsze kierunki do przetestowania poniżej.':watch.length?'Na razie obserwuj, nie zmieniaj strategii.':incomplete?'Nie ma jeszcze wystarczających danych do zalecenia zmian.':'Nie zalecamy zmian na podstawie tych porównań.'}</p>
   </div>
   {visible.map(m=><Recommendation key={m.key} metric={m} provisional={!group.complete} published={group.published}/>)}
   {good.length>0&&<div className="ei-advice-good"><h4>🟢 Co działa dobrze?</h4>
    {good.slice(0,3).map(m=><div className="ei-advice-good-row" key={m.key}><span>{shortLabels[m.key]??m.label}</span><b>+{number(m.delta)}{m.a>0?' (+'+number(100*m.delta/m.a)+'%)':''}</b></div>)}
    <p>V4 powtarzalnie osiąga wyższe wyniki w tych metrykach. Warto je kontrolować przy zmianach; więcej wysyłek nie zawsze oznacza większą korzyść.</p>
   </div>}
   {issues.length>0&&<div className="ei-advice-banner"><h4>💡 Następny kierunek rozwoju</h4><p>{actions[issues[0].key]??issues[0].direction} Porównaj na tych samych danych, kontrolując pozostałe wyniki.</p></div>}
   <details className="ei-block">
    <summary>Szczegółowe dane i uzasadnienia</summary>
    <p>{pairs} / {summary.rounds} rozpisek z porównaniem na wspólnych danych. Wyniki planowane.</p>
    <p>{date(group.from)}{group.from!==group.to?' – '+date(group.to):''}</p>
    <p className="ei-insight-context">Kontekst: sezon {group.seasonId??'—'}{group.eventEpoch?' · EVENT '+group.eventEpoch:''} · build {group.buildId?.slice(0,8)??'—'} · SHA {group.serverSha?.slice(0,8)??'—'}{group.lastRound!==null?' · '+(group.lastRound?'ostatnia runda':'nie ostatnia runda')+' · talie '+number(group.activeDecks):''}.</p>
    {groups.length>1&&<p>Nie łączymy różnych kontekstów.</p>}
    <p>Powtarzalność: minimum 3 wyniki w jednym kierunku i żadnego w przeciwnym. Mała próba lub niepełny kontekst — tylko obserwacje, bez zalecania zmian algorytmu.</p>
    <p>Kompromisy w dostępnych metrykach: {group.tradeoffs}/{group.count} par. Brak wykrytego kompromisu nie wyklucza go przy niepełnych danych.</p>
    {group.metrics.map(m=><MetricDetails key={m.key} metric={m}/>)}
    <Evidence group={group}/>
   </details>
  </>}
  {realization.unconfirmed>0&&<div className="ei-advice-banner"><h4>🟡 Sprawdź potwierdzenia wysyłek</h4>
   <p>{number(realization.unconfirmed)} z {number(realization.finalSends-realization.unknown)} ocenionych wysyłek nie ma potwierdzenia. Sprawdź realizację osobno od algorytmu; brak potwierdzenia nie dowodzi braku wysyłki.</p>
  </div>}
  <Observed observed={observed} summary={summary}/>
  <p className="ei-foot">Wyniki planowane, nie odebrane nagrody. Doradca nie zmienia strategii automatycznie.</p>
 </section>;
}
