import {useEffect,useRef,useState} from "react";
import {roastFacts,roastPrompt,roastText} from "./warRoast.mjs";

export default function WarRoastReport({battle}){
 const facts=roastFacts(battle);
 // A changed result or corrected attendance invalidates the old report, without a new paid request.
 return <Report key={JSON.stringify(facts)} facts={facts}/>;
}
function Report({facts}){
 const [report,setReport]=useState("");
 const [expanded,setExpanded]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const request=useRef(null);
 useEffect(()=>()=>{request.current?.abort();request.current=null;},[]);
 async function generate(){
  if(!facts||request.current)return;
  const controller=new AbortController();request.current=controller;setBusy(true);setError("");
  const timeout=setTimeout(()=>controller.abort(),30000);
  try{
   const res=await fetch("/api/gemini",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tryb:"war-roast",prompt:roastPrompt(facts)}),signal:controller.signal});
   if(!res.ok)throw Error(res.status===429?"Limit AI został osiągnięty. Spróbuj później.":"Nie udało się wygenerować komentarza. Spróbuj ponownie.");
   const data=await res.json(),txt=roastText(data,facts);
   if(request.current===controller){setReport(txt);setExpanded(false);}
  }catch(e){if(request.current===controller)setError(controller.signal.aborted?"Przekroczono czas generowania. Spróbuj ponownie.":e instanceof SyntaxError?"Nieprawidłowa odpowiedź AI. Spróbuj ponownie.":e.message||"Nie udało się wygenerować komentarza.");}
  finally{clearTimeout(timeout);if(request.current===controller){request.current=null;setBusy(false);}}
 }
 if(!facts)return <div style={{fontSize:12,color:"#aaa",marginBottom:10}}>Komentarz AI niedostępny — sprawdź dane walki.</div>;
 const excerpt=report.length>240?report.slice(0,240).replace(/\s+\S*$/u,"")+"…":report;
 const buttonStyle={minHeight:44,padding:"7px 10px",borderRadius:7,background:"var(--family-surface,#2c261a)",border:"1px solid var(--family-line,#806638)",color:"var(--family-tone,#e5c986)",fontSize:12,fontWeight:700,cursor:"pointer",whiteSpace:"normal",overflowWrap:"anywhere"};
 return <section className="family-roast" aria-label="Komentarz AI" style={{marginBottom:10,minWidth:0,overflowWrap:"anywhere"}}>
  {!report?<button type="button" disabled={busy} onClick={generate} style={buttonStyle}>{busy?"⏳ Generuję...":"💀 Komentarz AI"}</button>:<div style={{padding:12,borderLeft:"3px solid #b89a50",borderRadius:8,background:"#d5ad5810",color:"#ddd",fontSize:13,lineHeight:1.55,minWidth:0}}>
   <div style={{color:"#e5c986",fontWeight:700,letterSpacing:".4px",marginBottom:8}}>☠️ FAMILY ROAST REPORT</div>
   <div data-testid="roast-text" style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{expanded?report:excerpt}</div>
   <div style={{display:"flex",flexWrap:"wrap",gap:6,marginTop:10}}>
    <button type="button" style={buttonStyle} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"Zwiń komentarz":"Czytaj pełny komentarz"}</button>
    <button type="button" style={buttonStyle} disabled={busy} onClick={generate}>{busy?"⏳ Generuję...":"↻ Nowy komentarz"}</button>
   </div>
   <div style={{fontSize:10,color:"#aaa",marginTop:6}}>Satyra AI na podstawie zapisanych danych walki. Może zawierać pomyłki.</div>
  </div>}
  {error&&<div role="alert" style={{fontSize:12,color:"#ffaaaa",marginTop:6}}>{error}</div>}
 </section>;
}
