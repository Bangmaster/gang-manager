import React,{useEffect,useRef,useState} from "react";
import {createRegistrationController,PREF_KEY,LOCK_NAME} from "./pushRegistration.mjs";
import {obtainPushToken,revokePushToken,savePushDevice,removePushDevice} from "./firebase";
const adapter=()=>createRegistrationController({
 storage:window.localStorage,uuid:()=>crypto.randomUUID(),
 lock:fn=>navigator.locks.request(LOCK_NAME,fn),
 supported:()=>window.isSecureContext&&typeof Notification!=="undefined"&&"serviceWorker" in navigator&&!!navigator.locks?.request&&typeof crypto.randomUUID==="function",
 permission:()=>Notification.permission,requestPermission:()=>Notification.requestPermission(),
 obtainToken:obtainPushToken,revokeToken:revokePushToken,saveDevice:savePushDevice,removeDevice:removePushDevice,online:()=>navigator.onLine!==false
});
export function usePushRegistration(user,create=adapter){
 const login=user?.login,rola=user?.rola;
 const [status,setStatus]=useState("idle");
 const latest=useRef(null);latest.current={login,rola};
 const seq=useRef(0),busy=useRef(false);
 useEffect(()=>{
  if(!login||!rola){setStatus("idle");return;}
  const generation=++seq.current;
  const current=()=>seq.current===generation&&latest.current?.login===login&&latest.current?.rola===rola;
  setStatus("checking");
  Promise.resolve().then(()=>create().sync({login,rola},current)).then(r=>{if(current())setStatus(r.status);},()=>{if(current())setStatus("error");});
  const changed=e=>{if((e.key===PREF_KEY||e.key===null)&&latest.current?.login===login&&latest.current?.rola===rola){++seq.current;setStatus("changed");}};
  window.addEventListener("storage",changed);
  return ()=>{++seq.current;window.removeEventListener("storage",changed);};
 },[login,rola,create]);
 async function act(action){
  if(!login||!rola||busy.current)return;
  busy.current=true;const generation=++seq.current;
  const current=()=>seq.current===generation&&latest.current?.login===login&&latest.current?.rola===rola;
  setStatus("checking");
  try{const r=await create()[action]({login,rola},current);if(current())setStatus(r.status);return r;}
  catch{if(current())setStatus("error");return {status:"error"};}
  finally{busy.current=false;}
 }
 // Explicit sign-out revokes the installation. Closing the app does not.
 function disconnect(){
  if(!login||!rola)return Promise.resolve({status:"idle"});
  ++seq.current;
  try{return create().disconnect({login,rola});}catch{return Promise.resolve({status:"error"});}
 }
 return {status,enable:()=>act("enable"),disable:()=>act("disable"),refresh:()=>act("sync"),disconnect};
}
const labels={
 idle:"Nie aktywowano rejestracji na tym urządzeniu.",disabled:"Powiadomienia wyłączone w FAMILY.",checking:"Sprawdzam rejestrację…",registered:"Urządzenie zarejestrowane. Odbiór zależy od systemu i FCM.",denied:"Zgoda systemowa zablokowana. Zmień ustawienia powiadomień przeglądarki.",offline:"Brak sieci — rejestracja niepotwierdzona.",error:"Nie udało się potwierdzić rejestracji. Spróbuj ponownie.",unsupported:"Ta przeglądarka nie obsługuje wymaganej bezpiecznej rejestracji.", "pending-off":"Wyłączenie zapisane lokalnie, ale cofnięcie rejestracji niepotwierdzone. Połącz się z siecią i ponów.",changed:"Ustawienia zmieniono w innej karcie. Sprawdź rejestrację."
};
export function PushRegistrationPanel({registration}){
 const s=registration?.status||"idle",blocked=s==="checking"||s==="unsupported";
 return <section aria-label="Twoje powiadomienia" style={{background:"var(--card)",border:"1px solid var(--border)",borderRadius:10,padding:14,marginBottom:14}}>
  <h3 style={{color:"var(--accent)",fontSize:14,margin:"0 0 10px"}}>🔔 Twoje powiadomienia</h3>
  <div role="status" style={{fontSize:12,lineHeight:1.6,marginBottom:10,color:s==="registered"?"#79c99a":"var(--text)"}}>{labels[s]||labels.error}</div>
  <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
   {s!=="registered"&&s!=="pending-off"&&<button type="button" disabled={blocked||s==="denied"} onClick={registration?.enable} style={{minHeight:44,flex:"1 1 130px"}}>Włącz powiadomienia</button>}
   <button type="button" disabled={blocked} onClick={registration?.refresh} style={{minHeight:44,flex:"1 1 130px"}}>Sprawdź rejestrację</button>
   <button type="button" disabled={blocked||s==="disabled"} onClick={registration?.disable} style={{minHeight:44,flex:"1 1 130px"}}>{s==="pending-off"?"Ponów wyłączenie":"Wyłącz powiadomienia"}</button>
  </div>
  <p style={{fontSize:11,color:"var(--muted)",margin:"10px 0 0"}}>Zgoda jest zapamiętana na tym urządzeniu. Zamknięcie aplikacji nie wyłącza powiadomień. Wylogowanie odłącza urządzenie.</p>
 </section>;
}
