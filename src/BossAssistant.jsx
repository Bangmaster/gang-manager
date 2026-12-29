import React,{useState} from "react";
import {formatWarDamage} from "./walkiSeason";
import "./bossAssistant.css";
import {NOUNS,plural} from "./familyAchievements.mjs";
import {levelStatsNote,levelProvisional,levelOmissionNote} from "./levelProgress.mjs";

const signed=n=>n>0?"+"+n:String(n);
const unit=a=>a.unit==="damage"?formatWarDamage(a.value)+" DMG":a.unit==="pct"?"+"+a.value.toFixed(1)+"%":a.value+" "+plural(a.value,NOUNS.walki);
export default function BossAssistant({report,onOpenProfile}){
 const [period,setPeriod]=useState("week"),[expanded,setExpanded]=useState(false),[awardsOpen,setAwardsOpen]=useState(false);
 const r=report[period],winners=r.winners;
 const leaders=r.players.filter(p=>p.rank===1&&p.delta>0);
 const top=winners.length?winners:leaders;
 return <section className="ba-panel" aria-label="FAMILY BOSS ASSISTANT">
  <div className="ba-heading"><h3>ROZWÓJ FAMILY</h3><div className="ba-switch" role="group" aria-label="Okres rankingu">
   {[["week","Tydzień"],["season","Sezon"]].map(([value,label])=><button key={value} type="button" aria-pressed={period===value} onClick={()=>setPeriod(value)}>{label}</button>)}
  </div></div>
  {r.reason?<p role="status" className="ba-note">{r.reason}</p>:<>
   <div className="ba-summary"><div><small>Zapisany wzrost LVL</small><strong>{r.total===null?"—":signed(r.total)+(r.provisional?"*":"")}</strong></div><small>Porównywalni: {r.comparable}/{r.players.length}{r.provisional?" · wstępne: "+r.provisional:""}<br/>{period==="week"?"Tydzień (Warszawa)":"Bieżący sezon walk"}</small></div>
   {top.length>0&&<div className={winners.length?"ba-winner":"ba-provisional"}><small>{winners.length?(winners.length>1?"♛ KRÓLOWIE ROZWOJU":"♛ KRÓL ROZWOJU"):"Najwyższy zapisany przyrost · bez tytułu"}</small>
    {top.slice(0,2).map(p=><button type="button" className="ba-leader" key={p.id} onClick={()=>onOpenProfile?.(p.name)}><b>{p.name}</b><strong>{signed(p.delta)} LVL{levelProvisional(p)?"*":""}</strong></button>)}
    {top.length>2&&<small>+{top.length-2} ex aequo w rankingu</small>}
   </div>}
   {r.comparable===0&&<p className="ba-note">Brak porównywalnych pomiarów.</p>}
   {r.provisional>0&&<small className="ba-note">* Wynik wstępny — zapisany odczyt z ostrzeżeniem OCR lub bez flagi pewności.</small>}
   <button type="button" className="cc-disclosure ba-expand" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"Zwiń ranking":"Pokaż pełny ranking"}<span aria-hidden="true">{expanded?"−":"+"}</span></button>
   {expanded&&<div className="ba-details">
    <h4>Ranking przyrostów LVL</h4>
    {!r.players.length&&<p className="ba-note">Brak graczy w aktualnym składzie.</p>}
    <div className="ba-list">{r.players.map((p,i)=><button type="button" className="ba-player" key={String(p.id)+":"+i} onClick={()=>onOpenProfile?.(p.name)}><span className="ba-place">{p.rank===null?"—":p.rank+"."}</span><span className="ba-player-info"><b>{p.name}</b><small>{levelStatsNote(p)}</small>{p.omittedDetails?.length>0&&<small>{levelOmissionNote(p)}</small>}</span><strong className={p.delta===null?"ba-unknown":"ba-growth"}>{p.delta===null?"—":signed(p.delta)+" LVL"+(levelProvisional(p)?"*":"")}</strong></button>)}</div>
    <small className="ba-note">Aktualny skład. Potrzeba dwóch odczytów w różnych momentach. Wynik między pokazanymi datami; wstępny nie daje tytułu. {period==="week"?"Poniedziałek–niedziela (Warszawa).":"Bieżący sezon walk."}</small>
   </div>}
   <button type="button" className="cc-disclosure ba-expand" aria-expanded={awardsOpen} onClick={()=>setAwardsOpen(v=>!v)}>{awardsOpen?"Zwiń wyróżnienia":"Wyróżnienia ("+r.awards.length+")"}<span aria-hidden="true">{awardsOpen?"−":"+"}</span></button>
   {awardsOpen&&<div className="ba-details"><h4>Wyróżnienia {period==="week"?"tygodnia":"sezonu"}</h4>
    {!r.awards.length?<p className="ba-note">Brak podstaw do wyróżnień z zapisanych walk.</p>:<div className="ba-list">{r.awards.map(a=><button type="button" className="ba-award" key={a.id+":"+a.name} disabled={a.memberId===null} onClick={()=>onOpenProfile?.(a.name)}><span aria-hidden="true" className="ba-medal">{a.icon}</span><span className="ba-player-info"><small>{a.title}</small><b>{a.name}</b><small>{a.rule}</small><strong>{unit(a)}</strong></span></button>)}</div>}
   </div>}
  </>}
 </section>;
}
