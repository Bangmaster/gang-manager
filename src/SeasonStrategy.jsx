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
export function StrategyPriority({context,onOpenProfile}){
 const s=context?.selection;
 if(!s)return null;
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
