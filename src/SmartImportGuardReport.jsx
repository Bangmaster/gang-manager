import React,{useState,useEffect} from "react";
import {repairCandidates} from "./smartImportRepair.mjs";
const button={padding:"10px 12px",minHeight:44,border:"1px solid #aa8740",background:"#302515",color:"#f1cb75",borderRadius:8,fontWeight:700,fontSize:13,width:"100%",whiteSpace:"normal",cursor:"pointer"};
const tile={background:"#24211c",border:"1px solid #51432a",borderRadius:8,padding:8,minWidth:0};
function matchingOperations(kind,manifest,result){
 if(!manifest||!["verified","mismatch"].includes(result.status))return null;
 const changed=new Map(result.mismatches.filter(x=>x.kind==="card").map(x=>[x.key,x.observed]));
 const wrongCircles=new Set(result.mismatches.filter(x=>x.kind==="circle").map(x=>x.id));
 let count=0;
 for(const z of manifest.changes){
  const key=kind==="event"?z.key:z.klucz,expected=kind==="event"?z.value:z.wart===true;
  if(!changed.has(key)){count++;continue;}
  const observed=changed.get(key),dup=z.pole.startsWith("duplikaty");
  const actual=dup?["DUPLIKAT","NIESPÓJNY DUPLIKAT"].includes(observed):["POSIADA","DUPLIKAT"].includes(observed);
  if(actual===expected)count++;
 }
 for(const c of manifest.circles)if(c.before!==c.expected&&!wrongCircles.has(c.id))count++;
 return count;
}
export default function SmartImportGuardReport({kind,verification,review,busy,onRecheck,onRepair}){
 const [selected,setSelected]=useState([]),[confirmed,setConfirmed]=useState(false);
 useEffect(()=>{setSelected([]);setConfirmed(false);},[verification,review?.repair]);
 if(!review)return null;
 const v=verification,manifest=review.manifest,token=review.repair;
 const candidates=token&&review.committed&&onRepair&&v&&JSON.stringify(v)===JSON.stringify(review.repairReport)&&Date.now()<=token.deadline?repairCandidates(kind,manifest,v):[];
 const keys=selected.filter(k=>candidates.some(c=>c.key===k));
 const known=v&&["verified","mismatch"].includes(v.status);
 const cards=v?.mismatches.filter(x=>x.kind==="card").length??0,wrongCircles=v?.mismatches.filter(x=>x.kind==="circle").length??0;
 const verified=v?.status==="verified",good=verified&&review.committed;
 const title=v?({verified:review.repaired?"IMPORT ZWERYFIKOWANY PO NAPRAWIE":review.rechecked?"STAN DANYCH ZGODNY":"IMPORT ZWERYFIKOWANY",mismatch:"ROZBIEŻNOŚĆ PO ZAPISIE",context_changed:"KONTEKST KOLEKCJI ZMIENIONY",unavailable:"BRAK POTWIERDZENIA SERWERA"}[v.status]):busy?"KONTROLA DANYCH…":"WYNIK NIEPOTWIERDZONY";
 const approved=matchingOperations(kind,manifest,v||{});
 const advances=manifest.circles.filter(c=>c.before!==c.expected);
 const metrics=[["Miejsca kart zgodne",known?(v.checkedSlots-cards)+"/"+manifest.slots.length:"—"],["Zgodne zmiany planu",approved===null?"—":approved+"/"+manifest.total],["Kręgi zgodne",known?(v.checkedCircles-wrongCircles)+"/"+manifest.circles.length:"—"],["Rozbieżności",known?v.mismatches.length:"—"]];
 return <section aria-label={"Raport GUARD "+kind.toUpperCase()} style={{margin:"12px 0",background:"#171612",border:"1px solid #8a713c",borderRadius:12,padding:10,minWidth:0,overflowWrap:"anywhere",color:"#eee"}}>
  <div style={{textAlign:"center",fontSize:12,letterSpacing:1,color:"#e5bd68",fontWeight:700}}>♛ FAMILY SMART REPORT 1.1 · {kind.toUpperCase()}</div>
  <div role="status" style={{textAlign:"center",padding:"12px 0",fontWeight:700,color:good?"#4ade80":"#f5bd66"}}>{title}</div>
  {verified&&!review.committed&&<p style={{fontSize:12,color:"#f5bd66"}}>Stan danych zgodny, ale nie potwierdza wykonania transakcji.</p>}
  {review.repaired>0&&<p style={{fontSize:12,color:"#e5bd68"}}>Naprawione miejsca kart: {review.repaired}. Status dotyczy ponownego odczytu całego zatwierdzonego zakresu.</p>}
  <p style={{fontSize:12,margin:"0 0 8px"}}>{known?"Sprawdzono":"Zakres planu:"} {manifest.circles.length} graczy · Zmiany planu obejmują flagi kart i kręgi.</p>
  <div data-testid="guard-summary" style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:6}}>
   {metrics.map(([label,value])=><div key={label} data-testid={"guard-metric-"+label} style={tile}><div style={{fontSize:11,color:"#c6bda8"}}>{label}</div><strong style={{fontSize:18,color:"#e5bd68"}}>{value}</strong></div>)}
  </div>
  {advances.length>0&&<div data-testid="guard-advances" style={{...tile,marginTop:8,fontSize:12}}><strong>Awanse kręgów ({advances.length})</strong><div style={{color:"#c6bda8"}}>Naturalny reset kolekcji — nie jest rozbieżnością.</div>{advances.map(c=>{const wrong=known&&v.mismatches.some(d=>d.kind==="circle"&&d.id===c.id);return <div key={c.id} style={{marginTop:4}}>{c.nazwa} · K{c.before} → K{c.expected} · <span style={{color:known&&!wrong?"#4ade80":"#f5bd66"}}>{known?(wrong?"niezgodny":"zgodny"):"oczekiwany"}</span></div>;})}</div>}
  {manifest.excluded.length>0&&<p style={{fontSize:12}}>Pominięci: {manifest.excluded.map(p=>p.nazwa).join(", ")}</p>}
  {manifest.notScanned.length>0&&<p style={{fontSize:12}}>Poza skanem: {manifest.notScanned.map(p=>p.nazwa).join(", ")}</p>}
  {manifest.skipped.length>0&&<details style={{fontSize:12,marginTop:8}}><summary>Chronione ubytki ({manifest.skipped.length})</summary>{manifest.skipped.map(c=><div key={c.key}>{c.nazwa} · {c.talia} / {c.karta}</div>)}</details>}
  {onRecheck&&<button type="button" disabled={busy} onClick={onRecheck} style={{...button,marginTop:8}}>{busy?"Sprawdzam…":"Sprawdź ponownie (bez zapisu)"}</button>}
  {v?.status==="mismatch"&&<h4 style={{fontSize:13,color:"#ff947d",margin:"12px 0 4px"}}>Rozbieżności do sprawdzenia ({v.mismatches.length})</h4>}
  {v?.mismatches.map((d,i)=><div data-testid="guard-discrepancy" key={d.key||"circle-"+d.id+"-"+i} style={{...tile,marginTop:8,fontSize:12}}>
   <div style={{color:"#e5bd68"}}>{d.nazwa}{d.talia?" · "+d.talia:""}</div><strong>{d.kind==="circle"?"Krąg":d.karta}</strong>
   <div>Plan: {d.expected} · Serwer: <span style={{color:"#ff947d"}}>{d.observed}</span></div>
   {candidates.some(c=>c.key===d.key)&&<label style={{display:"flex",gap:8,alignItems:"center",minHeight:44}}><input type="checkbox" disabled={busy} checked={keys.includes(d.key)} onChange={e=>{const on=e.target.checked;setSelected(old=>on?[...old,d.key]:old.filter(k=>k!==d.key));setConfirmed(false);}}/>Napraw: {d.karta}</label>}
  </div>)}
  {candidates.length>0&&<div style={{marginTop:10}}>
   <label style={{display:"flex",gap:8,alignItems:"center",fontSize:12,minHeight:44}}><input type="checkbox" disabled={busy||!keys.length} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Sprawdziłem w grze, że zaznaczone karty / duplikaty nadal są posiadane.</label>
   <button type="button" disabled={busy||!confirmed||!keys.length} style={{...button,opacity:busy||!confirmed||!keys.length?0.5:1}} onClick={()=>{if(window.confirm("Naprawić "+keys.length+" miejsc kart? Powstanie backup. Aplikacja ponownie sprawdzi cały zatwierdzony zakres."))onRepair(token,{keys,confirmedInGame:true});}}>NAPRAW ZAZNACZONE ({keys.length})</button>
   <p style={{fontSize:11,color:"#c6bda8"}}>Naprawa tylko w terminie ważności skanu. Nie usuwa kart i nie zmienia kręgów.</p>
  </div>}
  {v?.status==="mismatch"&&!candidates.length&&<p style={{fontSize:12,color:"#f5bd66"}}>Naprawa niedostępna dla tego wyniku. Sprawdź dane w grze i wykonaj świeży skan, jeśli potrzeba.</p>}
  <p style={{fontSize:11,color:"#c6bda8",marginBottom:0}}>Zgodność w chwili odczytu serwera. Nie oznacza blokady późniejszych zmian.</p>
 </section>;
}
