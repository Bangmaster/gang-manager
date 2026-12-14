import React,{useState,useRef} from "react";
import SmartImportGuardReport from "./SmartImportGuardReport";
import {planEventImport,selectEventImport,eventImportBlocked,eventImportManifest,assertEventImportManifest} from "./smartImportEvent.mjs";

const button={padding:"9px 14px",border:"1px solid #a68b49",background:"#302515",color:"#f1cb75",borderRadius:8,fontWeight:"bold",fontSize:13,maxWidth:"100%",whiteSpace:"normal",cursor:"pointer"};
const label={display:"flex",gap:8,alignItems:"flex-start",overflowWrap:"anywhere"};
export default function SmartImportEventPanel({main,event,onSave,onVerify,onRepair}){
 const [scan,setScan]=useState(null),[ids,setIds]=useState([]),[losses,setLosses]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[verification,setVerification]=useState(null),[review,setReview]=useState(null);
 const lock=useRef(false),readSeq=useRef(0);
 let plan=null,problem="";
 if(scan){try{plan=planEventImport(scan,main,event);}catch(e){problem=e.message;}}
 const selected=plan?plan.filter(p=>ids.includes(p.id)):[];
 const selection={ids:selected.map(p=>p.id),confirmedLosses:losses.filter(k=>selected.some(p=>p.cards.some(c=>c.key===k&&c.requiresConfirmation)))};
 const active=plan&&selected.length?selectEventImport(plan,selection):null;
 const advances=selected.filter(p=>p.run>p.przed);
 const eventRound=eventImportBlocked(main?.aktywnaWymiana);
 const load=async e=>{
  const file=e.target.files?.[0];e.target.value="";
  if(!file||lock.current)return;
  const seq=++readSeq.current;
  setScan(null);setError("");setNotice("");setVerification(null);setReview(null);setIds([]);setLosses([]);
  try{
   if(file.size>16*1024*1024)throw Error("Plik przekracza 16 MB.");
   const data=JSON.parse(await file.text());
   if(seq!==readSeq.current)return;
   const next=planEventImport(data,main,event);
   setIds(next.map(p=>p.id));setScan(data);
  }catch(err){if(seq===readSeq.current)setError(err.message||"Nie udało się odczytać raportu.");}
 };
 const save=async()=>{
  if(lock.current||!scan||!active?.total)return;
  let invoked=false;
  try{
   const fresh=planEventImport(scan,main,event);
   const preview=selectEventImport(fresh,selection);
   if(!preview.total)return;
   const manifest=eventImportManifest(scan,selection);
   assertEventImportManifest(manifest,manifest,preview);
   const omitted=manifest.excluded.length?"\nPOMINIĘCI GRACZE: "+manifest.excluded.map(p=>p.nazwa).join(", "):"";
   const protectedLosses=manifest.skipped.length?"\nNiepotwierdzone utraty pominięte: "+manifest.skipped.length:"";
   if(!window.confirm("Zapisać "+preview.total+" zmian EVENT dla "+selection.ids.length+" osób?"+omitted+protectedLosses+(advances.length?"\nAwanse kręgów: "+advances.length+" (pełny reset kolekcji).":"")+"\nZmiany kręgów są niepodzielne. Przed zapisem powstanie backup."))return;
   lock.current=true;setBusy(true);setError("");setNotice("");
   invoked=true;setReview({manifest,committed:false,rechecked:false});
   const result=await onSave(scan,selection,manifest);
   setScan(null);setIds([]);setLosses([]);
   if(result?.total!==manifest.total||result?.skipped!==manifest.skipped.length||!result.verification){
    setError("Nie można potwierdzić wyniku zapisu. Sprawdź dane serwera przed kolejnym importem.");return;
   }
   setReview({manifest,committed:true,rechecked:false,repair:result.repair,repairReport:result.verification});setVerification(result.verification);
   if(result.verification.status==="verified")setNotice("Zapisano "+result.total+" zmian eventowych.");
   else setError("Zapis zatwierdzony, ale wynik nie został zweryfikowany. Nie ponawiaj importu w ciemno.");
  }catch(e){
   if(invoked){setScan(null);setIds([]);setLosses([]);if(e.importOutcome==="rejected")setReview(null);}
   setError((invoked&&e.importOutcome!=="rejected"?"Nie można potwierdzić wyniku zapisu. Sprawdź dane przed kolejnym importem. ":"")+(e.message||"Import nie powiódł się."));
  }
  finally{lock.current=false;setBusy(false);}
 };
 const recheck=async()=>{
  if(lock.current||!review||!onVerify)return;
  lock.current=true;setBusy(true);setError("");setNotice("");setVerification(null);setReview({...review,rechecked:true});
  try{
   const result=await onVerify(review.manifest);
   setVerification(result);setReview({...review,rechecked:true,repair:JSON.stringify(result)===JSON.stringify(review.repairReport)?review.repair:null});
   if(result?.status==="verified")setNotice(review.committed?"Stan danych zgodny podczas ponownej kontroli.":"Stan danych zgodny, ale nie potwierdza wykonania transakcji.");
   else setError("Kontrola nie potwierdziła zgodności danych.");
  }catch{setReview({...review,rechecked:true,repair:null});setError("Ponowny odczyt serwera nie powiódł się.");}
  finally{lock.current=false;setBusy(false);}
 };
 const repair=async(token,request)=>{
  if(lock.current||!review?.committed||review.repair!==token||!onRepair)return;
  lock.current=true;setBusy(true);setError("");setNotice("");setVerification(null);setReview({...review,repair:null});
  try{
   const result=await onRepair(token,request);
   setVerification(result.verification);setReview({...review,repair:result.repair,repairReport:result.verification,repaired:(review.repaired||0)+result.repairedCards});
   if(result.verification.status!=="verified")setError("Nie wszystkie dane są jeszcze zgodne. Sprawdź raport.");
  }catch(e){setError((e.importOutcome==="unknown"?"Niepotwierdzony wynik naprawy. Sprawdź ponownie bez zapisu. ":"")+(e.message||"Naprawa nie powiodła się."));}
  finally{lock.current=false;setBusy(false);}
 };
 return <section aria-label="SMART IMPORT EVENT" style={{marginTop:14,padding:14,border:"1px solid #94713a",background:"rgba(170,125,40,.07)",borderRadius:10,minWidth:0,overflowWrap:"anywhere"}}>
  <div style={{fontWeight:700,fontSize:14,color:"#e5bd68"}}>💎 SMART IMPORT EVENT 1.0</div>
  <p style={{fontSize:12,color:"var(--muted)",lineHeight:1.55}}>Pobierz świeży katalog przyciskiem powyżej, uruchom FAMILY EVENT v101 i wczytaj wynik_skanu_event.json. 7 talii · 63 karty na gracza. Raport diagnostyczny nie jest importem.</p>
  {eventRound&&<p role="status" style={{color:"#fa0",fontSize:12}}>Najpierw zakończ aktywną wymianę eventową.</p>}
  {!event&&<p role="status" style={{color:"#fa0",fontSize:12}}>Brak zsynchronizowanych danych eventu.</p>}
  <label style={{...button,display:"inline-block",boxSizing:"border-box",opacity:busy||eventRound||!event?.talieEvent?.length?0.6:1}}>⬆ Wczytaj wynik eventowy
   <input aria-label="Wczytaj wynik eventowy" type="file" accept=".json,application/json" disabled={busy||eventRound||!event?.talieEvent?.length} onChange={load} style={{display:"block",width:"100%",maxWidth:"100%",marginTop:6,color:"#ddd",fontSize:12}}/>
  </label>
  {notice&&<p role="status" style={{color:review&&!review.committed?"#fa0":"#00e676",fontSize:13}}>{notice}</p>}
  <SmartImportGuardReport kind="event" verification={verification} review={review} busy={busy} onRecheck={onVerify?recheck:null} onRepair={onRepair?repair:null}/>
  {(error||problem)&&<p role="alert" style={{color:"#ff9366",fontSize:12}}>{error||problem}</p>}
  {plan&&<div style={{marginTop:12}}>
   <div style={{fontSize:11,color:"var(--muted)"}}>Skan: {new Date(scan.data).toLocaleString("pl-PL")} · Epoka eventu zweryfikowana · Maks. 30 min od katalogu i skanu.</div>
   {selected.length<plan.length&&<p style={{color:"#fa0",fontSize:12}}>Pominięci gracze: {plan.filter(p=>!ids.includes(p.id)).map(p=>p.nazwa).join(", ")}.</p>}
   {!!active?.skipped&&<p style={{color:"#fa0",fontSize:12}}>Pominięte niepotwierdzone utraty: {active.skipped}. Pozostałe zmiany można zapisać.</p>}
   <div data-testid="smart-preview-summary" style={{padding:8,border:"1px solid #55462a",borderRadius:8,fontSize:12}}><strong>Wybrano {selected.length}/{plan.length} graczy · {active?.total||0} zmian planu · Awanse kręgów: {advances.length}</strong>{advances.map(p=><div key={p.id} style={{color:"#e5bd68"}}>{p.nazwa} · K{p.przed} → K{p.run} · naturalny reset</div>)}</div>
   <button type="button" disabled={busy||!active?.total} onClick={save} style={{...button,width:"100%",marginTop:8,minHeight:44,opacity:busy||!active?.total?0.5:1}}>{busy?"Zapisuję event…":active?.total?"Zapisz "+active.total+" zmian eventowych ("+selection.ids.length+" osób)":"Brak zmian eventowych do zapisania"}</button>
   {plan.map(p=>{
    const checked=ids.includes(p.id),transition=p.run>p.przed;
    const gain=p.cards.filter(c=>!c.before&&c.after).length,loss=p.cards.filter(c=>c.before&&!c.after).length,dupGain=p.cards.filter(c=>!c.beforeDup&&c.afterDup).length,dupLoss=p.cards.filter(c=>c.beforeDup&&!c.afterDup).length;
    return <article key={p.id} style={{borderBottom:"1px solid #59482d",padding:"10px 0",minWidth:0}}>
     <label style={{...label,fontWeight:700,fontSize:13,color:"var(--text)"}}><input type="checkbox" checked={checked} disabled={busy} onChange={e=>{const on=e.target.checked;setIds(old=>on?[...old,p.id]:old.filter(k=>k!==p.id));if(!on)setLosses(old=>old.filter(k=>!p.cards.some(c=>c.key===k)));}}/>{p.nazwa}</label>
     {transition&&<div style={{color:"#e5bd68",fontWeight:700,fontSize:12}}>Krąg eventowy K{p.przed} → K{p.run} · Pełny reset 63 kart</div>}
     <div style={{display:"flex",gap:8,flexWrap:"wrap",fontSize:12,margin:"4px 0"}}><span style={{color:"#00e676"}}>+{gain} kart</span><span style={{color:transition?"#e5bd68":loss?"#ff8b79":"var(--muted)"}}>−{loss} kart</span><span style={{color:"#83cfff"}}>+{dupGain} dup.</span><span style={{color:"var(--muted)"}}>−{dupLoss} dup.</span></div>
     {p.manual&&<div style={{fontSize:11,color:"#e5bd68"}}>Ręcznie potwierdzony nick lub licznik/krąg.</div>}
     {p.cards.length>0&&<details style={{fontSize:12,color:"var(--muted)"}}><summary style={{cursor:"pointer"}}>Szczegóły ({p.cards.length} kart)</summary>{p.cards.map(c=><div key={c.key} style={{margin:"4px 0"}}>{c.talia}: {c.karta} · {c.beforeDup?"duplikat":c.before?"posiada":"brak"} → {c.afterDup?"duplikat":c.after?"posiada":"brak"}</div>)}</details>}
     {p.cards.some(c=>c.requiresConfirmation)&&<details style={{fontSize:12,color:"#fa0",marginTop:6}}><summary style={{cursor:"pointer",minHeight:32}}>Utraty do potwierdzenia ({p.cards.filter(c=>c.requiresConfirmation).length}) · {p.cards.filter(c=>c.requiresConfirmation&&losses.includes(c.key)).length} zaznaczono</summary>{p.cards.filter(c=>c.requiresConfirmation).map(c=><label key={c.key} style={{...label,fontSize:12,color:"#fa0",marginTop:6}}>
      <input type="checkbox" disabled={busy||!checked} checked={losses.includes(c.key)} onChange={e=>{const on=e.target.checked;setLosses(old=>on?[...old,c.key]:old.filter(k=>k!==c.key));}}/>
      Potwierdzam utratę {c.before&&!c.after?"karty":"duplikatu"}: {c.talia} / {c.karta}
     </label>)}</details>}
    </article>;
   })}


  </div>}
  <p style={{fontSize:11,color:"var(--muted)",marginBottom:0}}>Backup i zapis w jednej transakcji. Kolekcje główne pozostają bez zmian.</p>
 </section>;
}
