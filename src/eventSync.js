import {useState,useRef,useCallback} from "react";
// Aktualizacja stanu wyłącznie po zatwierdzonym resecie. Chroni przed
// spóźnioną subskrypcją starej epoki do nadejścia nowej epoki.
const epoch=d=>typeof d?.eventEpoch==="string"&&d.eventEpoch?d.eventEpoch:"legacy";
export function useEventSnapshot(){
 const [dane,setDane]=useState(null);
 const latest=useRef(null),barrier=useRef(null);
 const publish=useCallback(d=>{latest.current=d;setDane(d);},[]);
 const przyjmijSnapshot=useCallback(d=>{
   if(!d)return;
   if(barrier.current){
     if(epoch(d)===barrier.current.stara)return;
     barrier.current=null;
   }
   publish(d);
 },[publish]);
 const przyjmijReset=useCallback((stara,d)=>{
   if(!d||!Array.isArray(d.talieEvent)||epoch(d)===stara)throw Error("Nieprawidłowe potwierdzenie resetu eventu.");
   // Jeżeli subskrypcja już dostarczyła nową epokę (lub jeszcze nowszą),
   // nie nadpisuj jej starszym wynikiem transakcji.
   if(epoch(latest.current)!==stara)return;
   barrier.current={stara};
   publish(d);
 },[publish]);
 return {dane,przyjmijSnapshot,przyjmijReset};
}
