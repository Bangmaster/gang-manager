import React,{useMemo,useState} from "react";
import {buildLeadership} from "./leadership.mjs";
import {formatWarDamage} from "./walkiSeason";
import "./leadership.css";

const format=a=>a.unit==="damage"?formatWarDamage(a.value):a.unit==="pct"?"+"+a.value.toFixed(1)+"%":a.value+(a.unit==="cards"?" kart":" walk");
function Awards({rows,showName=true}){
 return rows.length?<div className="fl-awards">{rows.map(a=><article key={a.id+":"+a.name} className="fl-award"><span aria-hidden="true">{a.icon}</span><div><b>{a.title}</b>{showName&&<strong>{a.name}</strong>}<small>{a.rule}</small></div><strong>{format(a)}</strong></article>)}</div>:<p className="fl-note">Brak osiągnięć spełniających kryteria w dostępnych danych.</p>;
}
export function LeadershipProfile({data,member,analysisVisible}){
 const [open,setOpen]=useState(false);
 const report=useMemo(()=>open?buildLeadership(data):null,[data,open]);
 const player=report?.players.find(p=>p.id===member.id);
 const awards=report?.awards.filter(a=>a.memberId===member.id)||[];
 return <section className="fl-panel"><button type="button" className="fl-toggle" aria-expanded={open} onClick={()=>setOpen(x=>!x)}><span aria-hidden="true">♛</span><span><b>{analysisVisible?"INTELLIGENCE 2.0":"Gablota osiągnięć"}</b><small>Sezon bieżący · pozytywne wyróżnienia</small></span><strong aria-hidden="true">{open?"−":"+"}</strong></button>
 {open&&(!report?.ready||!player?<p className="fl-note">Brak potwierdzonej, jednoznacznej kartoteki.</p>:<><h3>Osiągnięcia</h3><Awards rows={awards} showName={false}/>{analysisVisible&&<><h3>Forma bojowa</h3><div className="fl-trends">{player.trends.map(t=><article key={t.n}><small>{t.n} vs {t.n} wpisów</small><strong>{report.excluded||player.invalid||t.change===null?"—":(t.change>0?"+":"")+t.change.toFixed(1)+"%"}</strong><small>{t.currentMean===null?"Za mała próbka":formatWarDamage(t.currentMean)+" średnio"}</small></article>)}</div><p className="fl-note">{player.points.length} poprawnych wpisów DMG · {player.present}/{player.known} potwierdzonych obecności. Niepewne wyniki pomijane. Do trendu wymagane dwa pełne okna z dodatnią bazą.</p>{(report.excluded>0||player.invalid>0)&&<p className="fl-note">Wykryto konflikty danych — zmiana formy wstrzymana.</p>}</>}</>)}
 </section>;
}
