import React,{useMemo,useState} from "react";
import ReactDOM from "react-dom/client";
import CommandCenter from "../src/CommandCenter";

// Synthetic fixture extracted from the candidate's tested browser fixture.
function BossAssistantFixture(){
 const now=Date.parse("2026-12-26T14:00:00Z");
 const [role,setRole]=useState("admin"),[ready,setReady]=useState(true),[empty,setEmpty]=useState(false),[profile,setProfile]=useState("");
 const data=useMemo(()=>{
  const names=["ALFA","BRAVO","CHARLIE","BardzoDługiNickBezSpacjiDoTestuBossa"];
  const row=(i,poziom)=>({nazwa:names[i],poziom,poziomNiepewny:false,obrazenia:100*(i+1),bylNaWalce:true});
  const battle=(id,data,gracze)=>({id,data,nazwa:id,gracze});
  return {czlonkowie:names.map((nazwa,i)=>({id:String(i),nazwa,krag:1})),walki:empty?[]:[
   battle("old","2026-12-20T22:59:00Z",[row(0,100),row(1,50)]),
   battle("start","2026-12-20T23:00:00Z",[row(0,110),row(1,80),row(2,100)]),
   battle("middle","2026-12-23T12:00:00Z",[row(0,115),row(1,84),row(2,100)]),
   battle("end","2026-12-26T12:00:00Z",[row(0,120),row(1,90),row(2,100),row(3,500)])
  ],talie:[],posiadane:{},duplikaty:{}};
 },[empty]);
 return <main style={{padding:8,background:"#0b0c0e",minHeight:"100vh",color:"#ddd"}}>
  <header className="demo-header"><strong>FAMILY · TESTER OFFLINE</strong><small>Wyłącznie dane przykładowe · brak połączenia i zapisów</small></header>
  <label>Rola Bossa<select value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
  <button type="button" onClick={()=>setReady(v=>!v)}>Gotowość składu</button>
  <button type="button" onClick={()=>setEmpty(v=>!v)}>Puste walki</button>
  <output data-testid="boss-profile">{profile}</output>
  <CommandCenter user={{rola:role,login:"Demo"}} data={data} history={[]} statusOnline={{}} gangReady rosterReady={ready} historyReady clock={()=>now} onOpenProfile={setProfile}/>
 </main>;
}

ReactDOM.createRoot(document.getElementById("root")).render(<BossAssistantFixture/>);
