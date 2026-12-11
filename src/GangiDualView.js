import {useState,useRef,useCallback} from "react";
import GangiView from "./GangiView";
import GangiClassicView from "./GangiClassicView";
import {pendingConfirmationWrites} from "./versionGuard";

const storageKey="family-gangi-edition";
function initialEdition(){
  try{return localStorage.getItem(storageKey)==="new"?"new":"classic";}catch{return "classic";}
}

// Only one edition is mounted. Each has a strictly independent storage adapter.
// Do not discard files or OCR preview silently or switch during a write.
export default function GangiDualView({classicSubscriptions,...props}){
  const [edition,setEdition]=useState(initialEdition);
  const activity=useRef({});
  const report=useCallback((area,busy,dirty)=>{activity.current[area]={busy,dirty};},[]);
  const change=next=>{
    if(next===edition)return;
    const state=Object.values(activity.current);
    if(pendingConfirmationWrites()>0||state.some(x=>x.busy)){
      window.alert("Trwa operacja GANGI. Zakończ ją przed zmianą wersji.");return;
    }
    if(state.some(x=>x.dirty)&&!window.confirm("Zmiana wersji odrzuci niezapisane screeny lub odczyt. Kontynuować?"))return;
    try{localStorage.setItem(storageKey,next);}catch{}
    setEdition(next);
  };
  return <div>
    <div role="group" aria-label="Wersja modułu GANGI" style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,marginBottom:12}}>
      {[["classic","🕰 Stara wersja"],["new","⚡ Nowa wersja"]].map(([id,label])=><button key={id} type="button" aria-pressed={edition===id} onClick={()=>change(id)} style={{minHeight:44,borderRadius:8,border:edition===id?"1px solid var(--accent)":"1px solid #444",background:edition===id?"rgba(255,215,0,.12)":"var(--card-solid)",color:edition===id?"var(--accent)":"var(--muted)",fontWeight:700,fontSize:13,padding:"8px 4px",cursor:"pointer"}}>{label}</button>)}
    </div>
    {edition==="classic"?<GangiClassicView isAdmin={props.isAdmin} subscriptions={classicSubscriptions} onEditionState={report}/>:<GangiView {...props} onEditionState={report}/>}
  </div>;
}
