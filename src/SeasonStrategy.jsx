import React,{useState} from "react";
import {formatWarDamage} from "./walkiSeason";
import {readWarStrategy} from "./warStrategy.mjs";

const date=t=>new Date(t).toLocaleString("pl-PL",{timeZone:"Europe/Warsaw",dateStyle:"short",timeStyle:"short"});
const label=m=>m==="DMG"?"DMG — obrażenia":m==="LVL"?"LVL — rozwój poziomu":"Nieustalona";
const style={border:"1px solid #6b5936",borderRadius:10,padding:12,marginBottom:12,minWidth:0,overflowWrap:"anywhere"};
export function SeasonStrategyControl({state,ready,canEdit,onSave}){
 const selection=readWarStrategy(state,Date.now(),ready);
 const [choice,setChoice]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const save=async()=>{
  if(!canEdit||!ready||busy||!choice||choice===selection.mode||selection.status==="invalid")return;
  setBusy(true);setMessage("");
  try{const ok=await onSave(choice);if(ok!==true)throw Error("Nie zapisano strategii.");setChoice("");setMessage("Zapis potwierdzony. Oczekiwanie na synchronizację.");}
  catch(e){setMessage(e?.message||"Nie udało się zapisać.");}finally{setBusy(false);}
 };
 return <section style={style} aria-label="Strategia sezonu">
  <strong>Strategia sezonu: {label(selection.mode)}</strong>
  {selection.from&&<div>Od {date(selection.from)}</div>}
  {selection.status==="unready"&&<p>Synchronizacja danych.</p>}
  {selection.status==="invalid"&&<p>Nieprawidłowe dane strategii. Oceny wstrzymane.</p>}
  {canEdit&&onSave&&<div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginTop:8}}>
   <label>Nowy priorytet <select aria-label="Nowy priorytet sezonu" value={choice} disabled={!ready||busy||selection.status==="invalid"} onChange={e=>{setChoice(e.target.value);setMessage("");}}><option value="">Wybierz</option><option value="DMG">DMG</option><option value="LVL">LVL</option></select></label>
   <button type="button" disabled={!ready||busy||!choice||choice===selection.mode||selection.status==="invalid"} onClick={save}>Zapisz strategię</button>
   <small>Zmiana od chwili zapisu, bez przeliczania wcześniejszego okresu.</small>
  </div>}
  {message&&<p role="status">{message}</p>}
  {selection.changes.length>1&&<details><summary>Historia strategii</summary>{selection.changes.map(c=><p key={c.at}>{date(c.at)} · {label(c.mode)}</p>)}</details>}
 </section>;
}
export function StrategyPriority({context,onOpenProfile,compact=false}){
 const [expanded,setExpanded]=useState(false);
 const s=context?.selection;
 if(!s)return null;
 if(compact){
  const ranked=context.ranking,visible=expanded?ranked:ranked.slice(0,5);
  const title=s.mode==="DMG"?"TOP 5 · DMG":s.mode==="LVL"?"TOP 5 · LVL":"STRATEGIA SEZONU";
  return <section className="cc-block cc-priority" aria-label="Priorytet sezonu">
   <div className="cc-section-head"><h3>{expanded&&s.mode?"RANKING · "+s.mode:title}</h3>{s.mode&&<small>{s.mode==="DMG"?"Obrażenia":"Przyrost poziomu"}</small>}</div>
   {!s.mode?<p className="cc-muted">{s.status==="unready"?"Synchronizacja danych.":s.status==="invalid"?"Strategia do weryfikacji.":"Nieustalona · wybierz w WALKI."}</p>:<>
    <small>Od {date(s.from)} · {ranked.length} porównywalnych wyników</small>
    {!ranked.length?<p className="cc-muted">Brak wystarczających danych.</p>:<div className="cc-ranking" role="list">{visible.map(r=>{
     const position=ranked.findIndex(p=>p.value===r.value)+1;
     const val=(s.mode==="DMG"?formatWarDamage(r.value):"+"+r.value+" LVL")+(!r.verified?"*":"");
     const row=<><span className="cc-rank-place">{position}.</span><span className="cc-rank-name"><b>{r.name}</b>{expanded&&<small>{r.samples} {s.mode==="DMG"?"wyników":"pomiarów"}{s.mode==="DMG"?" · "+r.value.toLocaleString("pl-PL")+" DMG":""}</small>}</span><strong className={!r.verified?"cc-provisional":undefined}>{val}</strong></>;
     return <div key={String(r.id)} role="listitem">{onOpenProfile?<button className="cc-rank-row" type="button" onClick={()=>onOpenProfile(r.name)}>{row}</button>:<div className="cc-rank-row">{row}</div>}</div>;
    })}</div>}
    {context.leaders.length>0&&<p className="cc-rank-leaders"><b>{s.mode==="DMG"?"Lider obrażeń":"Lider rozwoju"}:</b> {context.leaders.join(", ")}</p>}
    {visible.some(r=>!r.verified)&&<small>* Pomiar niepełny lub wstępny — bez wyróżnienia.</small>}
    {ranked.length>0&&<button type="button" className="cc-disclosure" aria-expanded={expanded} onClick={()=>setExpanded(x=>!x)}>{expanded?"Zwiń ranking priorytetu":"Pokaż pełny ranking priorytetu"}<span aria-hidden="true">{expanded?"−":"+"}</span></button>}
   </>}
  </section>;
 }
 return <section style={style} aria-label="Priorytet sezonu">
  <strong>PRIORYTET SEZONU · {label(s.mode)}</strong>
  {s.from&&<div>Od {date(s.from)}</div>}
  {!s.mode?<p>Bez oceny wyników do czasu ustalenia strategii.</p>:<>
   <small>{s.mode==="DMG"?"Suma wiarygodnych obrażeń":"Przyrost LVL z pomiarów"} od zmiany strategii</small>
   {!context.ranking.length?<p>Brak wystarczających danych.</p>:<ol style={{paddingLeft:22,marginBottom:4}}>{context.ranking.slice(0,5).map(r=><li key={String(r.id)} style={{margin:"6px 0"}}>{onOpenProfile?<button type="button" onClick={()=>onOpenProfile(r.name)}>{r.name}</button>:r.name} · <b>{s.mode==="DMG"?formatWarDamage(r.value):"+"+r.value+" LVL"}{!r.verified?"*":""}</b></li>)}</ol>}
   {context.leaders.length>0&&<p><b>{s.mode==="DMG"?"Lider obrażeń":"Lider rozwoju"}:</b> {context.leaders.join(", ")}</p>}
   {context.ranking.slice(0,5).some(r=>!r.verified)&&<small>* Pomiar niepełny lub wstępny — bez wyróżnienia.</small>}
  </>}
 </section>;
}
