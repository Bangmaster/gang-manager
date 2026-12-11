import {useState,useRef,useCallback} from "react";
// Aktualizacja stanu wyłącznie po zatwierdzonym resecie. Chroni przed
// spóźnioną subskrypcją starej epoki do nadejścia nowej epoki.
const epoch=d=>typeof d?.eventEpoch==="string"&&d.eventEpoch?d.eventEpoch:"legacy";
export function useEventSnapshot(){
 const [{dane,ready},setSnapshot]=useState({dane:null,ready:false});
 const latest=useRef(null),barrier=useRef(null);
 const unavailable=useCallback(()=>setSnapshot(s=>s.ready?{...s,ready:false}:s),[]);
 const publish=useCallback((d,serverReady=false)=>{latest.current=d;setSnapshot({dane:d,ready:serverReady});},[]);
 const przyjmijSnapshot=useCallback((d,meta)=>{
   if(!d){unavailable();return;}
   if(barrier.current){
     if(epoch(d)===barrier.current.stara){unavailable();return;}
     if(meta===undefined||meta.ready===true)barrier.current=null;
   }
   publish(d,meta?.ready===true);
 },[publish,unavailable]);
 const przyjmijReset=useCallback((stara,d)=>{
   if(!d||!Array.isArray(d.talieEvent)||epoch(d)===stara)throw Error("Nieprawidłowe potwierdzenie resetu eventu.");
   if(epoch(latest.current)!==stara)return;
   barrier.current={stara};
   // A reset response is not a fresh listener snapshot of both documents.
   publish(d,false);
 },[publish]);
 return {dane,ready,przyjmijSnapshot,przyjmijReset,unavailable};
}
