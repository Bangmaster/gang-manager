import React,{useMemo,useState} from "react";
import {buildStrategyAwareIntelligence as buildIntelligence} from "./strategyContext.mjs";
import {formatWarDamage} from "./walkiSeason";
import "./intelligence.css";

const categories=[
 ["priority","PRIORITY TARGET","Do rozmowy","Sprawdź zapisy i okoliczności. Porozmawiaj z graczem, nie wydawaj automatycznego wyroku.","⚑"],
 ["support","TACTICAL SUPPORT","Do wsparcia","Regularna obecność, słabsze wyniki. Sprawdź strategię i zaproponuj wsparcie.","◎"],
 ["recognition","LOYALTY RECOGNITION","Wyróżnienia","Wzrost wyników i potwierdzane obowiązki. Rozważ wyróżnienie.","★"],
 ["guardian","DATA GUARDIAN","Do weryfikacji","Uzupełnij lub zweryfikuj dane przed oceną.","◇"]
];
const date=t=>new Date(t).toLocaleDateString("pl-PL",{timeZone:"Europe/Warsaw"});
const delta=n=>n==null?"—":(n>0?"+":"")+n.toLocaleString("pl-PL",{maximumFractionDigits:1})+"%";
const pct=n=>n==null?"—":n.toLocaleString("pl-PL",{maximumFractionDigits:1})+"%";
const status=v=>v===true?"Potwierdzono":v===false?"Brak potwierdzenia":"Nieznane";
function Trend({rows}){
 if(!rows?.length)return null;
 const max=Math.max(1,...rows.map(x=>x.obr)),points=rows.map((x,i)=>[12+i*276/Math.max(1,rows.length-1),72-58*x.obr/max]);
 return <svg viewBox="0 0 300 82" className="fi-trend" role="img" aria-label="Ostatnie sześć zapisanych wyników"><path d="M12 14H288 M12 43H288 M12 72H288" stroke="#514739" strokeDasharray="3 4" fill="none"/><polyline points={points.map(p=>p.join(",")).join(" ")} fill="none" stroke="#d7b46b" strokeWidth="2.5"/>{points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="3.5" fill="#eed28c"><title>{date(rows[i].ts)} · {formatWarDamage(rows[i].obr)}</title></circle>)}</svg>;
}
function Evidence({row}){
 return <details className="fi-evidence"><summary>Sprawdź dowody i ograniczenia</summary>
  {row.absences?.length>0&&<div><strong>WALKI · potwierdzone nieobecności na ważnych walkach</strong>{row.absences.map(x=><p key={x.id}>{date(x.ts)} · {x.label}</p>)}</div>}
  {row.damage?.length>0&&<div><strong>WALKI · wyniki użyte w analizie formy</strong>{row.damage.map(x=><p key={x.id}>{date(x.ts)} · {x.label} · {formatWarDamage(x.obr)}</p>)}</div>}
  {row.levels?.length>0&&<div><strong>WALKI · pomiary LVL użyte w analizie</strong>{row.levels.map(x=><p key={x.ts}>{date(x.ts)} · LVL {x.value}</p>)}</div>}
  {row.sessions?.length>0&&<div><strong>WYMIANY · ostatnie przypisane sesje</strong>{row.sessions.map(x=><p key={x.id}>{date(x.ts)} · {x.label} · {status(x.status)}</p>)}</div>}
  {row.attendance&&<p>Frekwencja: {row.attendance.present}/{row.attendance.known} znanych statusów, usprawiedliwione {row.attendance.excused}, wpisy bez statusu {row.attendance.unknown}. Brak wpisu nie jest nieobecnością.</p>}
  {row.notes?.map(n=><p key={n} className="fi-note">◇ {n}</p>)}
 </details>;
}
function PlayerCard({row,category,onOpenProfile}){
 const [key,title,label,recommend,icon]=category;
 return <article className={"fi-card fi-"+key} aria-label={label+" "+row.name}>
   <small className="fi-kicker">{icon} {title}</small>
   <h4>{row.name}</h4>
   {key==="priority"&&<><p>Ważne walki · nieobecności <b>{row.absences.length}</b></p><p>Niepotwierdzone sesje <b>{row.missed}/{row.sessions.length}</b></p></>}
   {(key==="support"||key==="recognition")&&<><p>{row.metric==="LVL"?"Zmiana tempa LVL/dzień (3 vs 3 pomiary)":"Zmiana średnich obrażeń (3 vs 3 wpisy)"} <b>{delta(row.trend)}</b></p><Trend rows={row.damage}/>{row.qualityWarning&&<small>Ostrzeżenie jakości odczytów</small>}<p>Frekwencja <b>{pct(row.attendance.pct)} ({row.attendance.present}/{row.attendance.known})</b></p></>}
   {key==="recognition"&&<p>Potwierdzone sesje <b>{row.confirmed}/{row.sessions.length}</b></p>}
   {key==="guardian"&&<p className="fi-note">{row.notes[0]}</p>}
   <p className="fi-recommend">{recommend}</p>
   <Evidence row={row}/>
   {row.id!=null&&onOpenProfile&&<button type="button" className="fi-profile" onClick={()=>onOpenProfile(row.name)}>Kartoteka {row.name} ›</button>}
 </article>;
}
export default function IntelligenceView({strategyState,roster,walki,history,active,ready,onOpenProfile,clock=Date.now}){
 const [filter,setFilter]=useState("all"),[refresh,setRefresh]=useState(0);
 // Clock is evaluated on opening, new existing snapshots, or an explicit local recalculation.
 const report=useMemo(()=>buildIntelligence({strategyState,roster,walki,history,active,ready,now:clock(),refresh}),[strategyState,roster,walki,history,active,ready,clock,refresh]);
 return <section className="fi-panel" aria-label="FAMILY INTELLIGENCE">
  <header className="fi-hero"><span aria-hidden="true">♛</span><h2>FAMILY INTELLIGENCE</h2><p>CLASSIFIED · LEADERS ONLY</p><small>KNOWLEDGE IS POWER</small></header>
  <div className="fi-caption"><b>BRIEFING OPERACYJNY</b><span>{date(report.from)} – {date(report.to)}</span></div>
  <p className="fi-note">Bieżący sezon walk · archiwalne rozpiski z ostatnich 14 dni (maks. 50 w historii, bez aktywnej). Nie znamy pełnej historii członkostwa. Sygnały nie są wyrokami.</p>
  <p className="fi-note">Serwer: {report.strategy.region==="asia"?"Azja":report.strategy.region==="europe"?"Europa":"nieustalony"} · Priorytet: {report.strategy.mode||"nieustalony"}{report.strategyFrom?" · ocena wyników od "+date(report.strategyFrom):" · bez oceny wyników DMG/LVL"}. Obecność i wymiany niezależnie od strategii.</p>
  {report.issues.length>0&&<div className="fi-alert" role="status">{report.issues.map(x=><p key={x}>{x}</p>)}</div>}
  {report.ready&&<>
  <div className="fi-totals" role="group" aria-label="Filtr rekomendacji">{categories.map(([key,,label])=><button key={key} type="button" className={"fi-count fi-"+key} aria-pressed={filter===key} onClick={()=>setFilter(f=>f===key?"all":key)}><strong>{report.groups[key].length}</strong><span>{label}</span></button>)}</div>
  <div className="fi-caption"><span>{report.battles} walk · {report.sessions} sesji w analizowanym oknie</span><button className="fi-local" type="button" onClick={()=>setRefresh(x=>x+1)}>Przelicz lokalnie</button></div>
  <div className="fi-cards">{categories.filter(x=>filter==="all"||filter===x[0]).flatMap(category=>report.groups[category[0]].map(row=><PlayerCard key={category[0]+":"+String(row.id??row.name)} row={row} category={category} onOpenProfile={onOpenProfile}/>))}</div>
  {categories.filter(x=>filter==="all"||filter===x[0]).every(x=>!report.groups[x[0]].length)&&<p className="fi-note">Brak sygnałów w wybranej kategorii. To nie jest gwarancja braku problemów.</p>}
  </>}
  <details className="fi-rules"><summary>Jak działają rekomendacje?</summary><p>Do rozmowy: ≥2 jawne nieobecności na ważnych walkach i ≥2 niepotwierdzone z ostatnich maks. 3 przypisanych, jednoznacznych sesji. Do wsparcia: spadek ≥25% i ≥80% frekwencji przy ≥4 znanych statusach. Wyróżnienie: wzrost ≥25%, taka sama frekwencja, 3/3 potwierdzone sesje i brak jawnej nieobecności na ważnej walce. Forma: 6 prawidłowych wyników od zmiany strategii; DMG porównuje średnie 3 vs 3, LVL tempo przyrostu na dzień w dwóch grupach 3 pomiarów, zapisane liczby, z ostrzeżeniem o jakości odczytów. U, braki, nieprzypisane sesje i kopie aktywnej rozpiski nie są przewinieniem. Potwierdzenie nie dowodzi dostawy. Dane obu dokumentów mogą synchronizować się niezależnie; sprawdź źródła przed decyzją.</p></details>
  <footer>LOYALTY · POWER · RESPECT</footer>
 </section>;
}
