import React,{useRef,useState} from "react";
import "./familySecurity.css";

const empty=[];
const normalized=value=>String(value??"").normalize("NFKC").trim().toLocaleLowerCase("pl-PL");
const isNew=row=>row.noweUrzadzenie===true||row.typ==="login_nowe_urzadzenie";
const isLogin=row=>["login","login_nowe_urzadzenie"].includes(row.typ);
const dateLabel=value=>{
 const date=new Date(value);
 return value==null||!Number.isFinite(date.getTime())?"Brak daty":date.toLocaleString("pl-PL");
};
const roleLabel=role=>({admin:"Administrator",zastepca:"Zastępca",czlonek:"Członek"}[role]||"Nieznana rola");
const eventLabel=row=>isNew(row)?"Nowe urządzenie":isLogin(row)?"Logowanie":row.typ==="wejscie"?"Wejście do aplikacji":row.typ==="pin_ustawiony"?"Ustawienie PIN-u":"Inne zdarzenie";
export default function FamilySecurityPanel({logs=null,blocks=null,isAdmin=false,canSeeBlocks=false,onBlock,onUnblock}){
 const [tab,setTab]=useState("all"),[search,setSearch]=useState(""),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState(null);
 const lock=useRef(false);
 const rows=Array.isArray(logs)?logs:empty, blocked=canSeeBlocks&&Array.isArray(blocks)?blocks:empty;
 const historyReady=Array.isArray(logs),blockReady=canSeeBlocks&&Array.isArray(blocks);
 const alerts=rows.filter(isNew),loginCount=rows.filter(isLogin).length;
 const match=row=>!search.trim()||normalized(row.nick).includes(normalized(search));
 const activeTab=tab==="blocks"&&!canSeeBlocks?"all":tab;
 const shown=(activeTab==="alerts"?alerts:rows).filter(match);
 const blockedSet=new Set(blocked.map(row=>row.fp));
 const perform=async(action,row)=>{
  if(lock.current||!isAdmin||!row.fp)return;
  const handler=action==="block"?onBlock:onUnblock;
  if(typeof handler!=="function"||(action==="unblock"&&!blockReady))return;
  lock.current=true;setBusy(true);setFeedback(null);
  try{
   const result=await handler(row.fp,row.nick);
   if(result===true)setFeedback({ok:true,text:action==="block"?"Zapisano blokadę urządzenia.":"Zapisano odblokowanie urządzenia."});
   else if(result===false)setFeedback({ok:false,text:"Nie zapisano zmiany. Sprawdź połączenie i spróbuj ponownie."});
  }catch{setFeedback({ok:false,text:"Nie zapisano zmiany. Sprawdź połączenie i spróbuj ponownie."});}
  finally{lock.current=false;setBusy(false);}
 };
 return <section className="family-security" aria-label="FAMILY SECURITY">
  <header className="fs-header">
   <span className="fs-shield" aria-hidden="true">🛡</span>
   <div><h2>FAMILY SECURITY</h2><p>Centrum bezpieczeństwa · historia aplikacji</p></div>
  </header>
  <div className="fs-stats">
   <div className="fs-stat fs-good"><strong>{historyReady?loginCount:"—"}</strong><span>Logowania</span></div>
   <div className="fs-stat fs-warn"><strong>—</strong><span>Błędne próby</span><small>Brak rejestracji</small></div>
   <div className="fs-stat fs-gold"><strong>{blockReady?blocked.length:"—"}</strong><span>Blokady</span>{!canSeeBlocks&&<small>Lista dla admina</small>}</div>
  </div>
  <p className="fs-note">Historia do 200 wpisów. Zdarzenia i blokady urządzeń nie są weryfikowane przez serwer logowania. Błędne próby nie są jeszcze rejestrowane.</p>
  <nav className="fs-tabs" aria-label="Widok historii">
   <button type="button" aria-pressed={activeTab==="all"} onClick={()=>setTab("all")}>Wszystkie</button>
   <button type="button" aria-pressed={activeTab==="alerts"} onClick={()=>setTab("alerts")}>Nowe urządzenia{historyReady?" ("+alerts.length+")":""}</button>
   {canSeeBlocks&&<button type="button" aria-pressed={activeTab==="blocks"} onClick={()=>setTab("blocks")}>Blokady{blockReady?" ("+blocked.length+")":""}</button>}
  </nav>
  <label className="fs-search">Szukaj nicku<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Wpisz nick…"/></label>
  {feedback&&<p role="status" className={feedback.ok?"fs-feedback fs-good":"fs-feedback fs-warn"}>{feedback.text}</p>}
  {activeTab==="blocks"?<div className="fs-list" aria-label="Zapisane blokady">
    {!blockReady?<p className="fs-empty">Oczekiwanie na listę blokad…</p>:blocked.filter(match).length===0?<p className="fs-empty">Brak pasujących blokad.</p>:blocked.filter(match).map((row,i)=><article key={i} className="fs-row fs-alert">
     <div className="fs-row-title"><strong>{row.nick||"Nieznany nick"}</strong><span className="fs-tag">Zapisana blokada</span></div>
     <p>{dateLabel(row.czas)} · urządzenie {row.fp||"—"}</p>{row.powod&&<p>{row.powod}</p>}
     {isAdmin&&row.fp&&<button type="button" className="fs-action fs-unblock" disabled={busy} onClick={()=>perform("unblock",row)}>Odblokuj urządzenie</button>}
    </article>)}
  </div>:<div className="fs-list" aria-label="Historia zdarzeń">
   {activeTab==="alerts"&&<p className="fs-note">Historyczne wpisy o nowych urządzeniach, nie licznik nieprzeczytanych alertów.</p>}
   {!historyReady?<p className="fs-empty">Oczekiwanie na historię…</p>:shown.length===0?<p className="fs-empty">Brak pasujących zdarzeń.</p>:shown.map((row,i)=><article key={i} className={"fs-row "+(isNew(row)?"fs-alert":isLogin(row)?"fs-login":"")}>
    <div className="fs-row-title"><strong>{row.nick||"Nieznany nick"}</strong><span className="fs-tag">{eventLabel(row)}</span></div>
    <p>{roleLabel(row.rola)} · {dateLabel(row.czas)}</p>
    {row.fp&&<p className="fs-id">Urządzenie: {row.fp}</p>}
    {isNew(row)&&isAdmin&&row.fp&&(blockedSet.has(row.fp)?<p className="fs-gold">Blokada zapisana</p>:<button type="button" className="fs-action fs-block" disabled={busy||(canSeeBlocks&&!blockReady)} onClick={()=>perform("block",row)}>Zablokuj urządzenie</button>)}
   </article>)}
  </div>}
 </section>;
}
