import {useLayoutEffect,useState,useSyncExternalStore} from "react";
import {createAttendanceQueue} from "./walkiAttendance.mjs";
import {measurePerformance,setBattleDraft,withProtectedOperation} from "./versionGuard";
const EMPTY=[];
const EMPTY_VIEW={overlay:new Map(),busy:false,error:null,warning:null,count:0,running:false};
const noop=()=>()=>{};
const emptySnapshot=()=>EMPTY_VIEW;

export function useAttendanceQueue(walki,save){
  const [queue]=useState(()=>{
    const token={};
    const warn=e=>{e.preventDefault();e.returnValue="";};
    let dirty=false;
    return createAttendanceQueue({
      save:patches=>withProtectedOperation(()=>measurePerformance("walki.obecnosc",()=>save(patches),r=>r==="ok")),
      onDirty:busy=>{
        if(dirty===busy)return;
        dirty=busy;setBattleDraft(token,busy);
        if(busy)window.addEventListener("beforeunload",warn);else window.removeEventListener("beforeunload",warn);
      }
    });
  });
  const base=walki||EMPTY;
  useLayoutEffect(()=>{queue.sync(base);},[queue,base]);
  return queue;
}
export function useAttendanceView(queue){
  return useSyncExternalStore(queue?.subscribe||noop,queue?.snapshot||emptySnapshot,queue?.snapshot||emptySnapshot);
}
export function AttendanceStatus({queue,showIdle=false}){
  const state=useAttendanceView(queue);
  if(!state.busy&&!state.warning&&!showIdle)return null;
  const failed=!!state.error;
  return <div className="family-attendance-status" style={{margin:"6px 12px",padding:8,borderRadius:6,border:"1px solid "+(failed?"#e76b69":"#8eb5ff"),fontSize:12,background:"#172130",color:"#e5e8ef"}}>
    <div role={failed?"alert":"status"}>{state.error==="konflikt"?"Konflikt obecności. Niezapisane zmiany są oznaczone; odrzuć je i sprawdź najnowszy stan.":state.error==="blad"?"Nie potwierdzono zapisu obecności. Zmiany oczekują na ponowienie lub odrzucenie.":state.busy?"Zapis i synchronizacja obecności: "+state.count+" zmian.":state.warning||"Obecność: gotowa do edycji."}</div>
    {failed&&state.warning&&<div>{state.warning}</div>}
    {failed&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:6}}>
      {state.error==="blad"&&<button type="button" onClick={()=>queue.retry()}>Ponów zapis</button>}
      <button type="button" onClick={()=>{if(window.confirm("Odrzucić niepotwierdzone zmiany obecności?"))queue.discard();}}>Odrzuć zmiany</button>
    </div>}
    {!state.busy&&state.warning&&<button type="button" onClick={()=>queue.dismissWarning()}>Zamknij</button>}
  </div>;
}
