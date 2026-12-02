import React,{useEffect,useState} from "react";
import {buildId,validBuildId,needsUpdate,pendingConfirmationWrites,subscribeConfirmationWrites} from "./versionGuard";

export default function VersionGate({children}){
  const [update,setUpdate]=useState(false);
  const [pending,setPending]=useState(pendingConfirmationWrites);
  useEffect(()=>subscribeConfirmationWrites(setPending),[]);
  useEffect(()=>{
    if(!validBuildId(buildId))return;
    let stopped=false,checking=false;
    const check=async()=>{
      if(stopped||checking||document.visibilityState==="hidden")return;
      checking=true;
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),8000);
      try{
        const r=await fetch("/version.json",{cache:"no-store",signal:controller.signal});
        if(!r.ok)return;
        const remote=await r.json();
        if(!stopped&&validBuildId(remote?.id))setUpdate(needsUpdate(buildId,remote));
      }catch(e){/* Offline or transient error: do not claim an update. */}
      finally{clearTimeout(timer);checking=false;}
    };
    check();
    const timer=setInterval(check,30000);
    window.addEventListener("focus",check);
    window.addEventListener("online",check);
    document.addEventListener("visibilitychange",check);
    return ()=>{stopped=true;clearInterval(timer);window.removeEventListener("focus",check);window.removeEventListener("online",check);document.removeEventListener("visibilitychange",check);};
  },[]);
  return <>
    <div inert={update?"":undefined} aria-hidden={update?true:undefined} style={update?{pointerEvents:"none"}:undefined}>{children}</div>
    {update&&<div role="dialog" aria-modal="true" aria-labelledby="family-update-title" style={{position:"fixed",inset:0,zIndex:2147483647,background:"rgba(0,0,0,.92)",display:"grid",placeItems:"center",padding:20}}>
      <div style={{maxWidth:420,width:"100%",boxSizing:"border-box",background:"#10101e",border:"1px solid #d4af37",borderRadius:12,padding:24,color:"#fff",textAlign:"center"}}>
        <h2 id="family-update-title" style={{color:"#e5c14b"}}>Dostępna aktualizacja FAMILY</h2>
        <p>{pending?"Trwa zapis wymiany. Nie zamykaj aplikacji.":"Odśwież aplikację, aby korzystać z najnowszej wersji."}</p>
        <button autoFocus disabled={pending>0} onClick={()=>{if(!pendingConfirmationWrites())window.location.reload();}} style={{width:"100%",padding:12,border:0,borderRadius:8,background:"#d4af37",color:"#111",fontWeight:"bold"}}>{pending?"Zapisywanie…":"Aktualizuj aplikację"}</button>
      </div>
    </div>}
  </>;
}
