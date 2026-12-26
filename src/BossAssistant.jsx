import React,{useState} from "react";
import {formatWarDamage} from "./walkiSeason";
import "./bossAssistant.css";

const date=new Intl.DateTimeFormat("pl-PL",{timeZone:"Europe/Warsaw",day:"2-digit",month:"2-digit",year:"numeric"});
const signed=n=>n>0?"+"+n:String(n);
const unit=a=>a.unit==="damage"?formatWarDamage(a.value)+" DMG":a.unit==="pct"?"+"+a.value.toFixed(1)+"%":a.value+" walk";
export default function BossAssistant({report,onOpenProfile}){
 const [period,setPeriod]=useState("week"),[expanded,setExpanded]=useState(false);
 const r=report[period],winners=r.players.filter(p=>p.rank===1&&p.delta>0);
 const visible=expanded?r.players:r.players.filter(p=>p.rank!==null&&p.rank<=3);
 return <section className="ba-panel" aria-label="FAMILY BOSS ASSISTANT">
  <header className="ba-heading"><span aria-hidden="true">♛</span><div><h3>BOSS ASSISTANT</h3><small>Rozwój i wyróżnienia FAMILY</small></div></header>
  <div className="ba-switch" role="group" aria-label="Okres rankingu">
   {[["week","Tydzień"],["season","Sezon"]].map(([value,label])=><button key={value} type="button" aria-pressed={period===value} onClick={()=>setPeriod(value)}>{label}</button>)}
  </div>
  {r.reason?<p role="status" className="ba-note">{r.reason}</p>:<>
   <div className="ba-summary"><small>Zmierzony wzrost LVL</small><strong>{r.total===null?"—":signed(r.total)}</strong><small>Porównywalne pomiary: {r.comparable}/{r.players.length} graczy</small></div>
   {winners.length>0&&<div className="ba-winner"><span aria-hidden="true">♛</span><small>{winners.length>1?"KRÓLOWIE ROZWOJU":"KRÓL ROZWOJU"}</small>{winners.map(p=><button type="button" key={p.id} onClick={()=>onOpenProfile?.(p.name)}>{p.name} <strong>{signed(p.delta)} LVL</strong></button>)}</div>}
   <h4>Ranking przyrostów LVL</h4>
   {!visible.length&&<p className="ba-note">Brak porównywalnych pomiarów. Potrzeba co najmniej dwóch pewnych odczytów w różnych momentach.</p>}
   <div className="ba-list">{visible.map((p,i)=><button type="button" className="ba-player" key={String(p.id)+":"+i} onClick={()=>onOpenProfile?.(p.name)}><span className="ba-place">{p.rank===null?"—":p.rank+"."}</span><span className="ba-player-info"><b>{p.name}</b><small>{p.reason||date.format(p.from)+" – "+date.format(p.to)+" · "+p.samples+" pom."}</small></span><strong className={p.delta===null?"ba-unknown":"ba-growth"}>{p.delta===null?"—":signed(p.delta)+" LVL"}</strong></button>)}</div>
   {r.players.length>visible.length||expanded?<button className="ba-expand" type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"Zwiń ranking":"Pokaż pełny ranking"}</button>:null}
   <small className="ba-note">Tylko aktualny skład i pewne odczyty z walk. Wynik między pokazanymi datami, niekoniecznie od początku okresu. {period==="week"?"Poniedziałek–niedziela (Warszawa).":"Bieżący sezon walk."}</small>
   <h4>Wyróżnienia {period==="week"?"tygodnia":"sezonu"}</h4>
   {!r.awards.length?<p className="ba-note">Brak podstaw do wyróżnień z zapisanych walk.</p>:<div className="ba-list">{r.awards.map(a=><button type="button" className="ba-award" key={a.id+":"+a.memberId} onClick={()=>onOpenProfile?.(a.name)}><span aria-hidden="true" className="ba-medal">{a.icon}</span><span className="ba-player-info"><small>{a.title}</small><b>{a.name}</b><small>{a.rule}</small><strong>{unit(a)}</strong></span></button>)}</div>}
  </>}
 </section>;
}
