import React,{useEffect,useRef,useState} from "react";
import {buildId,validBuildId,createVersionMonitor,pendingConfirmationWrites,subscribeConfirmationWrites,pendingBattleDrafts,subscribeBattleDrafts,updateMode,canReloadForUpdate,readPerformance} from "./versionGuard";

export default function VersionGate({children}){
  const [update,setUpdate]=useState(false);
  const [pending,setPending]=useState(pendingConfirmationWrites);
  const [draft,setDraft]=useState(pendingBattleDrafts);
  const mode=updateMode(update,pending,draft);
  const blocking=mode==="required";
  useEffect(()=>{const off=subscribeBattleDrafts(setDraft);setDraft(pendingBattleDrafts());return off;},[]);
  const [diag,setDiag]=useState({remote:null,checkedAt:null,error:null});
  const [details,setDetails]=useState(false);
  const [perf,setPerf]=useState([]);
  const content=useRef(null),monitor=useRef(null);
  useEffect(()=>{const off=subscribeConfirmationWrites(setPending);setPending(pendingConfirmationWrites());return off;},[]);
  useEffect(()=>{
    if(!validBuildId(buildId)){setDiag(d=>({...d,error:"Brak identyfikatora wersji w aplikacji"}));return;}
    const m=createVersionMonitor({current:buildId,visible:()=>document.visibilityState!=="hidden",
      fetchVersion:async stamp=>{
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),8000);
        try{
          const r=await fetch("/version.json?t="+stamp,{cache:"no-store",signal:controller.signal});
          if(!r.ok)throw Error("HTTP "+r.status);
          return await r.json();
        }finally{clearTimeout(timer);}
      },
      onResult:r=>{setDiag(d=>({...d,...r}));if(r.update)setUpdate(true);}
    });
    monitor.current=m;
    const wake=()=>{if(document.visibilityState!=="hidden")void m.check(true);};
    const poll=()=>void m.check();
    wake();
    const timer=setInterval(poll,15000);
    window.addEventListener("focus",wake);
    window.addEventListener("online",wake);
    window.addEventListener("pageshow",wake);
    document.addEventListener("visibilitychange",wake);
    document.addEventListener("resume",wake);
    return ()=>{m.stop();monitor.current=null;clearInterval(timer);window.removeEventListener("focus",wake);window.removeEventListener("online",wake);window.removeEventListener("pageshow",wake);document.removeEventListener("visibilitychange",wake);document.removeEventListener("resume",wake);};
  },[]);
  useEffect(()=>{if(content.current)content.current.inert=blocking;},[blocking]);
  const diagnostic=<div style={{fontSize:11,color:"#aaa",overflowWrap:"anywhere",textAlign:"left"}}>Lokalna: {buildId||"brak"}<br/>Serwer: {diag.remote||"brak"}<br/>Ostatnia kontrola: {diag.checkedAt?new Date(diag.checkedAt).toLocaleTimeString():"—"}<br/>{diag.error?"Błąd: "+diag.error:""}<button onClick={()=>monitor.current?.check(true)} style={{display:"block",marginTop:6}}>Sprawdź teraz</button><button onClick={()=>setPerf(readPerformance())} style={{display:"block",marginTop:6,minHeight:44}}>Pokaż / odśwież pomiary wydajności</button>{perf.length>0&&<div aria-label="Pomiary wydajności" style={{marginTop:8}}>{[...perf].reverse().map((entry,i)=><div key={i}>{entry.label}: {entry.ms} ms · {entry.ok?"OK":"BŁĄD"}</div>)}</div>}</div>;
  return <>
    <div ref={content} aria-hidden={blocking?true:undefined} style={blocking?{pointerEvents:"none"}:undefined}>{children}</div>
    {!update&&<div style={{position:"relative",background:"#111827",borderRadius:6,color:"#aaa",padding:6,margin:"8px 12px 12px",textAlign:"right"}}><button aria-label="Diagnostyka wersji" onClick={()=>setDetails(x=>!x)} style={{fontSize:12,minHeight:44,background:"transparent",color:"#aaa",border:0}}>ⓘ wersja</button>{details&&diagnostic}</div>}
    {mode==="deferred"&&<div role="status" style={{position:"fixed",top:0,left:0,right:0,zIndex:2147483647,background:"#422d08",color:"#ffe0a0",padding:"5px 10px",fontSize:12,textAlign:"center",pointerEvents:"none"}}>Aktualizacja FAMILY dostępna. {pending?"Trwa operacja — nie odświeżaj.":"Dokończ zapis walki lub odrzuć szkic."}</div>}
    {blocking&&<div role="dialog" aria-modal="true" aria-labelledby="family-update-title" style={{position:"fixed",inset:0,zIndex:2147483647,background:"rgba(0,0,0,.92)",display:"grid",placeItems:"center",padding:20}}>
      <div style={{maxWidth:420,width:"100%",boxSizing:"border-box",background:"#10101e",border:"1px solid #d4af37",borderRadius:12,padding:24,color:"#fff",textAlign:"center"}}>
        <h2 id="family-update-title" style={{color:"#e5c14b"}}>Dostępna aktualizacja FAMILY</h2>
        <p>{pending?"Trwa zapis wymiany. Nie zamykaj aplikacji.":"Odśwież aplikację, aby korzystać z najnowszej wersji. Niezapisane formularze mogą zostać utracone."}</p>
        <button autoFocus disabled={pending>0} onClick={()=>{if(canReloadForUpdate())window.location.reload();}} style={{width:"100%",padding:12,border:0,borderRadius:8,background:"#d4af37",color:"#111",fontWeight:"bold"}}>{pending?"Zapisywanie…":"Aktualizuj aplikację"}</button>
        <details style={{marginTop:12}}><summary>Diagnostyka wersji</summary>{diagnostic}</details>
      </div>
    </div>}
  </>;
}
