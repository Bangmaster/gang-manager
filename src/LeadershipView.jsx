import React,{useMemo,useState} from "react";
import {leadershipTrend} from "./leadership.mjs";
import {collectorAwards,recordedAwards} from "./familyRecords.mjs";
import {resolveWarStatistics} from "./warStatistics.mjs";
import {NOUNS,plural} from "./familyAchievements.mjs";
import {formatWarDamage} from "./walkiSeason";
import "./leadership.css";

const format=a=>a.unit==="damage"?formatWarDamage(a.value):a.unit==="pct"?"+"+a.value.toFixed(1)+"%":a.value+" "+plural(a.value,a.unit==="cards"?NOUNS.karty:NOUNS.walki);
function Awards({rows,showName=true}){
 return rows.length?<div className="fl-awards">{rows.map(a=><article key={a.id+":"+a.name} className="fl-award"><span aria-hidden="true">{a.icon}</span><div><b>{a.title}</b>{showName&&<strong>{a.name}</strong>}<small>{a.rule}</small></div><strong>{format(a)}</strong></article>)}</div>:<p className="fl-note">Brak osiągnięć spełniających kryteria w dostępnych danych.</p>;
}
// Awards and form come from the recorded WALKI snapshot, like Records and COMMAND.
export function playerForm({walki,roster,talie,posiadane,ready},warStatistics,member){
 if(!ready||!Array.isArray(walki)||!Array.isArray(roster)||roster.filter(m=>m?.nazwa===member.nazwa).length!==1)return null;
 const statistics=resolveWarStatistics(warStatistics,{walki,roster,ready}),g=statistics.byName.get(member.nazwa),points=(g?.historiaObr||[]).map(h=>({damage:h.obr}));
 return {awards:[...recordedAwards(statistics,roster),...collectorAwards(talie,roster,posiadane)].filter(a=>a.name===member.nazwa),
  trends:[5,10,20].map(n=>leadershipTrend(points,n)),points:points.length,present:g?.obecnosciLacznie||0,known:(g?.obecnosciLacznie||0)+(g?.nieobecnosciLacznie||0)};
}
export function LeadershipProfile({data,warStatistics,member,analysisVisible}){
 const [open,setOpen]=useState(false);
 const player=useMemo(()=>open?playerForm(data,warStatistics,member):null,[data,warStatistics,member,open]);
 return <section className="fl-panel"><button type="button" className="fl-toggle" aria-expanded={open} onClick={()=>setOpen(x=>!x)}><span aria-hidden="true">♛</span><span><b>{analysisVisible?"INTELLIGENCE 2.0":"Gablota osiągnięć"}</b><small>Sezon bieżący · pozytywne wyróżnienia</small></span><strong aria-hidden="true">{open?"−":"+"}</strong></button>
 {open&&(!player?<p className="fl-note">Brak potwierdzonej, jednoznacznej kartoteki.</p>:<><h3>Osiągnięcia</h3><Awards rows={player.awards} showName={false}/>{analysisVisible&&<><h3>Forma bojowa</h3><div className="fl-trends">{player.trends.map(t=><article key={t.n}><small>{t.n} vs {t.n} wpisów</small><strong>{t.change===null?"—":(t.change>0?"+":"")+t.change.toFixed(1)+"%"}</strong><small>{t.currentMean===null?"Za mała próbka":formatWarDamage(t.currentMean)+" średnio"}</small></article>)}</div><p className="fl-note">Wpisy DMG: {player.points} · obecności: {player.present}/{player.known}. Te same zapisy co w Walkach. Do trendu wymagane dwa pełne okna z dodatnią bazą.</p></>}</>)}
 </section>;
}
