import React,{useState} from "react";
import ReactDOM from "react-dom/client";
import {ToolsPanel} from "../src/FamilyTools";
import {MotywStyle} from "../src/FamilyAppearance";
import {MOTYWY} from "../src/familyAppearance.mjs";
import {toolsLeader,toolMode,TOOLS_HOME,availableTools} from "../src/familyTools.mjs";
const sha=__FAMILY_TOOLS_TESTER_SHA__;
function Tester(){
 const [role,setRole]=useState("admin"),[tab,setTab]=useState("tools"),[mode,setMode]=useState(TOOLS_HOME),[theme,setTheme]=useState("gold");
 const user={rola:role},allowed=toolsLeader(user),active=toolMode(mode,user);
 const open=()=>{setTab("tools");setMode(TOOLS_HOME);};
 return <main className="demo-shell">
 <MotywStyle motyw={MOTYWY[theme]} rozmiar="normalny"/>
 <label>Motyw <select value={theme} onChange={e=>setTheme(e.target.value)}>{Object.entries(MOTYWY).map(([id,m])=><option key={id} value={id}>{m.nazwa}</option>)}</select></label>{" "}
 <header className="demo-header"><b>♛ FAMILY · NOWE KAFELKI NARZĘDZI</b><small>SHA {sha.slice(0,12)} · tester offline</small></header>
 <label>Rola demonstracyjna <select value={role} onChange={e=>{setRole(e.target.value);setTab("walki");setMode(TOOLS_HOME);}}><option value="admin">Administrator</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option><option value="guest">Niezalogowany</option></select></label>
 <nav className="demo-nav" aria-label="Nawigacja demo"><button onClick={()=>setTab("walki")}>Walki</button>{allowed&&<button onClick={open} aria-current={tab==="tools"?"page":undefined}>Narzędzia</button>}</nav>
 {allowed&&tab==="tools"?<ToolsPanel user={user} mode={mode} onMode={setMode}>{active!==TOOLS_HOME&&<section className="demo-page"><h2>{availableTools(user).find(t=>t.id===active)?.label}</h2><p>Przykładowy ekran narzędzia. Tester sprawdza nawigację, kafelki, role i ulubione; nie wykonuje operacji produkcyjnych.</p></section>}</ToolsPanel>:<p>{tab==="walki"?"Walki — ekran demonstracyjny":"Brak dostępu"}</p>}
 </main>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<Tester/>);
