import React,{useState} from "react";
import {formatWarDamage} from "./walkiSeason";
import {readWarStrategy} from "./warStrategy.mjs";
import CommandCardHead from "./CommandCardHead";

const date=t=>new Date(t).toLocaleString("pl-PL",{timeZone:"Europe/Warsaw",dateStyle:"short",timeStyle:"short"});
const label=m=>m==="DMG"?"DMG — obrażenia":m==="LVL"?"LVL — rozwój poziomu":"Nieustalona";
const style={border:"1px solid var(--family-line,#6b5936)",borderRadius:10,padding:12,marginBottom:12,minWidth:0,overflowWrap:"anywhere"};
export function SeasonStrategyControl({state,ready,canEdit,onSave,compact=false}){
 const selection=readWarStrategy(state,Date.now(),ready);
 const [choice,setChoice]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const save=async()=>{
  if(!canEdit||!ready||busy||!choice||choice===selection.mode||selection.status==="invalid")return;
  setBusy(true);setMessage("");
  try{const ok=await onSave(choice);if(ok!==true)throw Error("Nie zapisano strategii.");setChoice("");setMessage("Zapis potwierdzony. Oczekiwanie na synchronizację.");}
  catch(e){setMessage(e?.message||"Nie udało się zapisać.");}finally{setBusy(false);}
 };
 return <section style={style} aria-label="Strategia sezonu">
  {compact?<div className="wk-strategia"><span>Strategia: <strong style={{color:"var(--family-tone,#efce85)"}}>{selection.mode||"nieustalona"}</strong>, serwer {selection.region==="asia"?"Azja":selection.region==="europe"?"Europa":"nieustalony"}</span>{selection.from&&<small>od {date(selection.from).split(",")[0]}</small>}</div>:<>
  <strong>Strategia sezonu: {label(selection.mode)}</strong>
  <div>Serwer: {selection.region==="asia"?"Azja":selection.region==="europe"?"Europa":"nieustalony"}</div>
  {selection.from&&<div>Od {date(selection.from)}</div>}</>}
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
// Region describes the current server, never filters or rewrites past battles.
// A single transaction commits both independent controls; old clients/readers retain mode history.
export function CommandSeasonControl({state,ready,canEdit,onSave}){
 const selection=readWarStrategy(state,Date.now(),ready),key=JSON.stringify(state??null);
 const [draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const active=draft?.key===key?draft:null;
 const region=active?.region??selection.region,mode=active?.mode??selection.mode;
 const initial=active?.initial??true;
 const editable=canEdit&&!!onSave,disabled=!editable||!ready||busy||selection.status==="invalid";
 const dirty=region!==selection.region||mode!==selection.mode;
 const choose=change=>{if(disabled)return;setDraft({key,region,mode,initial,...change});setMessage("");};
 const save=async()=>{
  if(disabled||!dirty)return;setBusy(true);setMessage("");
  try{const ok=await onSave({...(mode!==selection.mode?{mode,fromSeasonStart:!selection.mode&&initial}:{}),...(region!==selection.region?{region}:{})});
   if(ok!==true)throw Error("Nie zapisano ustawień.");setDraft(null);setMessage("Zapis potwierdzony.");}
  catch(e){setMessage(e?.message||"Nie udało się zapisać ustawień.");}finally{setBusy(false);}
 };
 return <section className="cc-block cc-season-config" aria-label="Serwer i priorytet sezonu">
  <CommandCardHead icon="testy" title="Sezon"/>
  <div className="cc-season-switches">
   <div><small>Aktualny serwer</small><div className="cc-segments" role="group" aria-label="Aktualny serwer">{[["asia","Azja"],["europe","Europa"]].map(([value,label])=><button type="button" key={value} aria-pressed={region===value} disabled={disabled} onClick={()=>choose({region:value})}>{label}</button>)}</div></div>
   <div><small>Priorytet sezonu</small><div className="cc-segments" role="group" aria-label="Priorytet sezonu">{["LVL","DMG"].map(value=><button type="button" key={value} aria-pressed={mode===value} disabled={disabled} onClick={()=>choose({mode:value})}>{value}</button>)}</div></div>
  </div>
  {!ready?<small>Synchronizacja danych.</small>:selection.status==="invalid"?<small role="status">Ustawienia do weryfikacji.</small>:<>
   {editable&&dirty&&<> {!selection.mode&&mode&&<label className="cc-season-initial"><input type="checkbox" checked={initial} disabled={busy} onChange={e=>choose({initial:e.target.checked})}/> Od początku bieżącego sezonu</label>}
    <button className="cc-season-save" type="button" onClick={save} disabled={busy}>{busy?"Zapisywanie…":"Zapisz ustawienia"}</button></>}
   {!editable&&<small>Zmiana tylko przez administratora.</small>}
  </>}
  {message&&<small role="status">{message}</small>}
 </section>;
}
export function StrategyPriority({context,onOpenProfile,compact=false}){
 const [expanded,setExpanded]=useState(false);
 const s=context?.selection;
 if(!s)return null;
 if(compact){
  const ranked=context.ranking,visible=expanded?ranked:ranked.slice(0,5);
  const title=s.mode==="DMG"?"TOP 5 · DMG":s.mode==="LVL"?"TOP 5 · LVL":"Strategia sezonu";
  return <section className="cc-block cc-priority" aria-label="Priorytet sezonu">
   <CommandCardHead icon="osiagniecia" title={expanded&&s.mode?"RANKING · "+s.mode:title}>{s.mode&&<small>{s.mode==="DMG"?"Obrażenia":"Przyrost poziomu"}</small>}</CommandCardHead>
   {!s.mode?<p className="cc-muted">{s.status==="unready"?"Synchronizacja danych.":s.status==="invalid"?"Strategia do weryfikacji.":"Nieustalona · ustaw w COMMAND."}</p>:<>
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
   <small>{s.mode==="DMG"?"Suma zapisanych obrażeń":"Przyrost LVL z pomiarów"} od zmiany strategii</small>
   {!context.ranking.length?<p>Brak wystarczających danych.</p>:<ol style={{paddingLeft:22,marginBottom:4}}>{context.ranking.slice(0,5).map(r=><li key={String(r.id)} style={{margin:"6px 0"}}>{onOpenProfile?<button type="button" onClick={()=>onOpenProfile(r.name)}>{r.name}</button>:r.name} · <b>{s.mode==="DMG"?formatWarDamage(r.value):"+"+r.value+" LVL"}{!r.verified?"*":""}</b></li>)}</ol>}
   {context.leaders.length>0&&<p><b>{s.mode==="DMG"?"Lider obrażeń":"Lider rozwoju"}:</b> {context.leaders.join(", ")}</p>}
   {context.ranking.slice(0,5).some(r=>!r.verified)&&<small>* Pomiar niepełny lub wstępny — bez wyróżnienia.</small>}
  </>}
 </section>;
}
